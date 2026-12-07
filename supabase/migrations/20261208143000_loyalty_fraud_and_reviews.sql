-- Merchant-facing fraud protection and visit-triggered Google review requests.
alter table public.loyalty_programs
  add column if not exists rapid_scan_window_seconds integer not null default 90
    check (rapid_scan_window_seconds between 15 and 600);

alter table public.loyalty_automation_settings
  add column if not exists review_after_visits integer not null default 3
    check (review_after_visits between 1 and 50);

drop policy if exists "Owners read repeat scans" on public.loyalty_audit_logs;
drop policy if exists "Owners read fraud signals" on public.loyalty_audit_logs;
create policy "Owners read fraud signals" on public.loyalty_audit_logs for select to authenticated
  using (establishment_id = (select auth.uid()) and event_type in
    ('duplicate_scan_blocked','rapid_scan_blocked','scan_limit_reached','scan_too_far','card_limit_reached'));
grant select on public.loyalty_audit_logs to authenticated;

-- Classify a repeated scan as rapid when it follows the counted visit inside the shop's window.
create or replace function public._classify_loyalty_fraud_event()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_window integer; v_visit timestamptz;
begin
  if new.event_type <> 'duplicate_scan_blocked' or new.entity_reference is null then return new; end if;
  select coalesce(p.rapid_scan_window_seconds,90) into v_window
    from public.loyalty_programs p where p.establishment_id=new.establishment_id;
  select requested_at into v_visit from public.loyalty_visits
    where membership_id::text=new.entity_reference order by requested_at desc limit 1;
  if v_visit is not null and new.created_at <= v_visit + make_interval(secs=>v_window)
     and not exists(select 1 from public.loyalty_audit_logs a where a.establishment_id=new.establishment_id
       and a.entity_reference=new.entity_reference and a.event_type='rapid_scan_blocked'
       and a.created_at > new.created_at-make_interval(secs=>v_window)) then
    insert into public.loyalty_audit_logs(establishment_id,event_type,entity_reference,metadata)
    values(new.establishment_id,'rapid_scan_blocked',new.entity_reference,
      jsonb_build_object('window_seconds',v_window,'seconds_after_visit',greatest(0,extract(epoch from new.created_at-v_visit)::integer)));
  end if;
  return new;
end $$;
drop trigger if exists classify_loyalty_fraud_event on public.loyalty_audit_logs;
create trigger classify_loyalty_fraud_event after insert on public.loyalty_audit_logs
for each row execute function public._classify_loyalty_fraud_event();
revoke all on function public._classify_loyalty_fraud_event() from public,anon,authenticated;

-- One safe merchant endpoint saves both protection and review settings.
create or replace function public.save_my_loyalty_features(
  p_max_scans_per_day integer,
  p_rapid_scan_window_seconds integer,
  p_location_required boolean,
  p_geofence_radius integer,
  p_google_review_enabled boolean,
  p_google_review_url text,
  p_review_after_visits integer
) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_url text:=nullif(btrim(coalesce(p_google_review_url,'')),'');
begin
  if v_user is null then raise exception 'merchant_auth_required'; end if;
  if p_max_scans_per_day not between 1 and 20 then raise exception 'invalid_scan_limit'; end if;
  if p_rapid_scan_window_seconds not between 15 and 600 then raise exception 'invalid_rapid_window'; end if;
  if p_geofence_radius not between 25 and 1000 then raise exception 'invalid_geofence_radius'; end if;
  if p_review_after_visits not between 1 and 50 then raise exception 'invalid_review_threshold'; end if;
  if v_url is not null and v_url !~ '^https://([a-z0-9-]+\.)*google\.[^/]+/|^https://g\.page/|^https://maps\.app\.goo\.gl/' then
    raise exception 'invalid_google_review_url';
  end if;
  if p_location_required and not exists(select 1 from public.butcher_profiles where id=v_user and latitude is not null and longitude is not null) then
    raise exception 'position_required';
  end if;
  update public.loyalty_programs set max_scans_per_day=p_max_scans_per_day,
    rapid_scan_window_seconds=p_rapid_scan_window_seconds,location_required=coalesce(p_location_required,false),
    geofence_radius=p_geofence_radius,updated_at=now() where establishment_id=v_user;
  if not found then raise exception 'programme_not_found'; end if;
  update public.butcher_profiles set google_review_url=v_url,updated_at=now() where id=v_user;
  insert into public.loyalty_automation_settings(establishment_id,google_review_enabled,review_after_visits,updated_at)
  values(v_user,coalesce(p_google_review_enabled,false),p_review_after_visits,now())
  on conflict(establishment_id) do update set google_review_enabled=excluded.google_review_enabled,
    review_after_visits=excluded.review_after_visits,updated_at=now();
  insert into public.loyalty_audit_logs(establishment_id,actor_id,event_type,entity_reference,metadata)
  values(v_user,v_user,'merchant_features_updated',v_user::text,jsonb_build_object('review_after_visits',p_review_after_visits));
  return jsonb_build_object('ok',true);
end $$;
revoke all on function public.save_my_loyalty_features(integer,integer,boolean,integer,boolean,text,integer) from public,anon;
grant execute on function public.save_my_loyalty_features(integer,integer,boolean,integer,boolean,text,integer) to authenticated;

-- The public card receives a review link only after enough approved visits.
create or replace function public._loyalty_card_json(p_membership_id uuid)
returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object(
    'first_name',m.first_name,'points_balance',m.points_balance,'last_visit_at',m.last_visit_at,
    'business_name',b.business_name,'city',b.city,'address',b.address,'postal_code',b.postal_code,
    'logo_url',b.image_url,'public_token',p.public_token,'validation_mode',p.validation_mode,
    'points_required',v.points_required,'reward_description',v.reward_description,'terms',v.terms,
    'approved_visits',(select count(*) from public.loyalty_visits x where x.membership_id=m.id and x.status='approved' and not x.is_test),
    'google_review_url',case when coalesce(s.google_review_enabled,false) and b.google_review_url is not null
      and (select count(*) from public.loyalty_visits x where x.membership_id=m.id and x.status='approved' and not x.is_test)>=coalesce(s.review_after_visits,3)
      then b.google_review_url end,
    'available_rewards',(select count(*) from public.loyalty_rewards r where r.membership_id=m.id and r.status='available' and not r.is_test),
    'visited_today',exists(select 1 from public.loyalty_visits x where x.membership_id=m.id
      and x.local_visit_date=(now() at time zone 'Europe/Paris')::date and x.status in ('approved','pending')))
  from public.loyalty_memberships m
  join public.loyalty_programs p on p.establishment_id=m.establishment_id
  join public.butcher_profiles b on b.id=m.establishment_id
  left join public.loyalty_automation_settings s on s.establishment_id=m.establishment_id
  join lateral(select * from public.loyalty_program_versions x where x.program_id=p.id order by x.version_number desc limit 1)v on true
  where m.id=p_membership_id
$$;
revoke all on function public._loyalty_card_json(uuid) from public,anon,authenticated;

-- Review e-mails are queued on progress, not immediately when consent is recorded.
create or replace function public._queue_loyalty_consent_emails()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_settings public.loyalty_automation_settings; v_member public.loyalty_memberships;
begin
  if new.consent_type<>'email_marketing' or not new.consent_status then return new; end if;
  select * into v_member from public.loyalty_memberships where id=new.membership_id;
  insert into public.loyalty_automation_settings(establishment_id) values(v_member.establishment_id) on conflict do nothing;
  select * into v_settings from public.loyalty_automation_settings where establishment_id=v_member.establishment_id;
  if v_settings.welcome_enabled then
    insert into public.loyalty_email_events(establishment_id,membership_id,event_type)
    values(v_member.establishment_id,v_member.id,'welcome') on conflict do nothing;
  end if;
  return new;
end $$;

create or replace function public._queue_loyalty_progress_emails()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_required integer; v_settings public.loyalty_automation_settings; v_cycle integer; v_visits integer;
begin
  if new.points_balance=old.points_balance or new.email is null then return new; end if;
  if not exists(select 1 from public.loyalty_consents where membership_id=new.id and consent_type='email_marketing' and consent_status) then return new; end if;
  select v.points_required into v_required from public.loyalty_programs p
    join lateral(select points_required from public.loyalty_program_versions where program_id=p.id order by version_number desc limit 1)v on true
    where p.establishment_id=new.establishment_id;
  if v_required is null then return new; end if;
  insert into public.loyalty_automation_settings(establishment_id) values(new.establishment_id) on conflict do nothing;
  select * into v_settings from public.loyalty_automation_settings where establishment_id=new.establishment_id;
  v_cycle:=(select count(*)::integer from public.loyalty_rewards where membership_id=new.id);
  v_visits:=(select count(*)::integer from public.loyalty_visits where membership_id=new.id and status='approved' and not is_test);
  if new.points_balance=v_required-2 and v_settings.near_reward_enabled then
    insert into public.loyalty_email_events(establishment_id,membership_id,event_type,cycle)
    values(new.establishment_id,new.id,'near_reward',v_cycle) on conflict do nothing;
  end if;
  if new.points_balance>=v_required and v_settings.reward_unlocked_enabled then
    insert into public.loyalty_email_events(establishment_id,membership_id,event_type,cycle)
    values(new.establishment_id,new.id,'reward_unlocked',v_cycle) on conflict do nothing;
  end if;
  if v_settings.google_review_enabled and v_visits>=v_settings.review_after_visits
     and exists(select 1 from public.butcher_profiles where id=new.establishment_id and google_review_url is not null) then
    insert into public.loyalty_email_events(establishment_id,membership_id,event_type,send_after)
    values(new.establishment_id,new.id,'google_review',now()+make_interval(mins=>v_settings.review_delay_minutes)) on conflict do nothing;
  end if;
  return new;
end $$;

notify pgrst,'reload schema';
