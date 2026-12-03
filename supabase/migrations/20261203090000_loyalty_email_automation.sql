-- Consent-aware loyalty e-mails, Google review invitations and duplicate-scan visibility.
alter table public.butcher_profiles
  add column if not exists google_review_url text;

create table if not exists public.loyalty_automation_settings (
  establishment_id uuid primary key references public.butcher_profiles(id) on delete cascade,
  welcome_enabled boolean not null default true,
  near_reward_enabled boolean not null default true,
  reward_unlocked_enabled boolean not null default true,
  google_review_enabled boolean not null default true,
  review_delay_minutes integer not null default 5 check (review_delay_minutes between 1 and 10080),
  updated_at timestamptz not null default now()
);

create table if not exists public.loyalty_email_events (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.butcher_profiles(id) on delete cascade,
  membership_id uuid not null references public.loyalty_memberships(id) on delete cascade,
  event_type text not null check (event_type in ('welcome','near_reward','reward_unlocked','google_review')),
  cycle integer not null default 0,
  send_after timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','processing','sent','failed','cancelled')),
  attempts integer not null default 0,
  resend_id text,
  error_message text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (membership_id, event_type, cycle)
);
create index if not exists loyalty_email_events_due_idx
  on public.loyalty_email_events (status, send_after) where status in ('pending','failed');

alter table public.loyalty_automation_settings enable row level security;
alter table public.loyalty_email_events enable row level security;
grant select, insert, update on public.loyalty_automation_settings to authenticated;
grant select on public.loyalty_email_events to authenticated;

drop policy if exists "Owners manage loyalty automations" on public.loyalty_automation_settings;
create policy "Owners manage loyalty automations" on public.loyalty_automation_settings for all to authenticated
  using (establishment_id = auth.uid() or public.is_platform_admin())
  with check (establishment_id = auth.uid() or public.is_platform_admin());
drop policy if exists "Owners read loyalty email events" on public.loyalty_email_events;
create policy "Owners read loyalty email events" on public.loyalty_email_events for select to authenticated
  using (establishment_id = auth.uid() or public.is_platform_admin());

create or replace function public.save_my_loyalty_automation(
  p_google_review_url text,
  p_welcome_enabled boolean default true,
  p_near_reward_enabled boolean default true,
  p_reward_unlocked_enabled boolean default true,
  p_google_review_enabled boolean default true
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_url text := nullif(btrim(coalesce(p_google_review_url,'')), '');
begin
  if v_user is null or not exists(select 1 from public.butcher_profiles where id=v_user) then raise exception 'merchant_auth_required'; end if;
  if v_url is not null and v_url !~ '^https://' then raise exception 'invalid_google_review_url'; end if;
  update public.butcher_profiles set google_review_url=v_url, updated_at=now() where id=v_user;
  insert into public.loyalty_automation_settings(establishment_id,welcome_enabled,near_reward_enabled,reward_unlocked_enabled,google_review_enabled,updated_at)
  values(v_user,coalesce(p_welcome_enabled,true),coalesce(p_near_reward_enabled,true),coalesce(p_reward_unlocked_enabled,true),coalesce(p_google_review_enabled,true),now())
  on conflict(establishment_id) do update set welcome_enabled=excluded.welcome_enabled,near_reward_enabled=excluded.near_reward_enabled,
    reward_unlocked_enabled=excluded.reward_unlocked_enabled,google_review_enabled=excluded.google_review_enabled,updated_at=now();
  return jsonb_build_object('ok',true,'google_review_url',v_url);
end $$;

create or replace function public._queue_loyalty_consent_emails()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_settings public.loyalty_automation_settings; v_member public.loyalty_memberships;
begin
  if new.consent_type <> 'email_marketing' or not new.consent_status then return new; end if;
  select * into v_member from public.loyalty_memberships where id=new.membership_id;
  insert into public.loyalty_automation_settings(establishment_id) values(v_member.establishment_id) on conflict do nothing;
  select * into v_settings from public.loyalty_automation_settings where establishment_id=v_member.establishment_id;
  if v_settings.welcome_enabled then
    insert into public.loyalty_email_events(establishment_id,membership_id,event_type) values(v_member.establishment_id,v_member.id,'welcome') on conflict do nothing;
  end if;
  if v_settings.google_review_enabled and exists(select 1 from public.butcher_profiles where id=v_member.establishment_id and google_review_url is not null) then
    insert into public.loyalty_email_events(establishment_id,membership_id,event_type,send_after)
    values(v_member.establishment_id,v_member.id,'google_review',now()+make_interval(mins=>v_settings.review_delay_minutes)) on conflict do nothing;
  end if;
  return new;
end $$;

create or replace function public._queue_loyalty_progress_emails()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_required integer; v_settings public.loyalty_automation_settings; v_cycle integer;
begin
  if new.points_balance = old.points_balance or new.email is null then return new; end if;
  if not exists(select 1 from public.loyalty_consents where membership_id=new.id and consent_type='email_marketing' and consent_status) then return new; end if;
  select v.points_required into v_required from public.loyalty_programs p
    join lateral(select points_required from public.loyalty_program_versions where program_id=p.id order by version_number desc limit 1) v on true
    where p.establishment_id=new.establishment_id;
  if v_required is null then return new; end if;
  insert into public.loyalty_automation_settings(establishment_id) values(new.establishment_id) on conflict do nothing;
  select * into v_settings from public.loyalty_automation_settings where establishment_id=new.establishment_id;
  v_cycle := (select count(*)::integer from public.loyalty_rewards where membership_id=new.id);
  if new.points_balance = v_required-2 and v_settings.near_reward_enabled then
    insert into public.loyalty_email_events(establishment_id,membership_id,event_type,cycle) values(new.establishment_id,new.id,'near_reward',v_cycle) on conflict do nothing;
  end if;
  if new.points_balance >= v_required and v_settings.reward_unlocked_enabled then
    insert into public.loyalty_email_events(establishment_id,membership_id,event_type,cycle) values(new.establishment_id,new.id,'reward_unlocked',v_cycle) on conflict do nothing;
  end if;
  return new;
end $$;

drop trigger if exists queue_loyalty_consent_emails on public.loyalty_consents;
create trigger queue_loyalty_consent_emails after insert or update of consent_status on public.loyalty_consents
for each row execute function public._queue_loyalty_consent_emails();
drop trigger if exists queue_loyalty_progress_emails on public.loyalty_memberships;
create trigger queue_loyalty_progress_emails after update of points_balance on public.loyalty_memberships
for each row execute function public._queue_loyalty_progress_emails();

revoke all on function public.save_my_loyalty_automation(text,boolean,boolean,boolean,boolean) from public;
grant execute on function public.save_my_loyalty_automation(text,boolean,boolean,boolean,boolean) to authenticated;
revoke all on function public._queue_loyalty_consent_emails() from public,anon,authenticated;
revoke all on function public._queue_loyalty_progress_emails() from public,anon,authenticated;

-- Duplicate scans are already blocked by loyalty_one_visit_per_member_day.
-- Keep an auditable event whenever the database rejects a second scan that day.
create or replace function public.log_loyalty_duplicate_scan(p_establishment uuid,p_membership uuid)
returns void language sql security definer set search_path=public as $$
  insert into public.loyalty_audit_logs(establishment_id,event_type,entity_reference,metadata)
  values(p_establishment,'duplicate_scan_blocked',p_membership::text,jsonb_build_object('blocked_at',now()))
$$;
revoke all on function public.log_loyalty_duplicate_scan(uuid,uuid) from public,anon,authenticated;

create or replace function public._loyalty_record_visit(p_program_id uuid, p_membership_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_program public.loyalty_programs; v_member public.loyalty_memberships; v_version public.loyalty_program_versions;
  v_date date := (now() at time zone 'Europe/Paris')::date; v_status public.loyalty_visit_status;
  v_visit uuid; v_reward uuid; v_balance integer; v_unlocked boolean := false;
begin
  select * into v_program from public.loyalty_programs where id=p_program_id;
  select * into v_member from public.loyalty_memberships where id=p_membership_id for update;
  if v_member.status <> 'active' then return jsonb_build_object('result','membership_inactive'); end if;
  v_status := case when v_program.validation_mode='automatic' then 'approved' else 'pending' end;
  begin
    insert into public.loyalty_visits(establishment_id,customer_id,membership_id,local_visit_date,validation_method,status,approved_at)
    values(v_member.establishment_id,v_member.customer_id,v_member.id,v_date,v_program.validation_mode,v_status,case when v_status='approved' then now() end)
    returning id into v_visit;
  exception when unique_violation then
    insert into public.loyalty_audit_logs(establishment_id,event_type,entity_reference,metadata)
    values(v_member.establishment_id,'duplicate_scan_blocked',v_member.id::text,jsonb_build_object('local_visit_date',v_date,'blocked_at',now()));
    return jsonb_build_object('result','already_today','duplicate_blocked',true);
  end;
  if v_status='approved' then
    update public.loyalty_memberships set points_balance=points_balance+1,last_visit_at=now() where id=v_member.id returning points_balance into v_balance;
    insert into public.loyalty_point_transactions(membership_id,visit_id,points_delta,transaction_type) values(v_member.id,v_visit,1,'visit');
    select * into v_version from public.loyalty_program_versions where program_id=v_program.id order by version_number desc limit 1;
    if v_balance >= v_version.points_required then
      insert into public.loyalty_rewards(membership_id,program_version_id,reward_snapshot)
      values(v_member.id,v_version.id,jsonb_build_object('description',v_version.reward_description,'type',v_version.reward_type,'value',v_version.reward_value)) returning id into v_reward;
      update public.loyalty_memberships set points_balance=points_balance-v_version.points_required where id=v_member.id;
      insert into public.loyalty_point_transactions(membership_id,reward_id,points_delta,transaction_type) values(v_member.id,v_reward,-v_version.points_required,'reward_unlock');
      v_unlocked := true;
    end if;
  end if;
  return jsonb_build_object('result',v_status,'reward_unlocked',v_unlocked,'duplicate_blocked',false);
end $$;
revoke all on function public._loyalty_record_visit(uuid,uuid) from public,anon,authenticated;

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname='process-loyalty-email-events';
  perform cron.schedule(
    'process-loyalty-email-events','*/5 * * * *',
    $job$select net.http_post(url:='https://juoyoqcmpqkcwsdtanhv.supabase.co/functions/v1/butcher-loyalty-automation',headers:='{"Content-Type":"application/json"}'::jsonb,body:='{}'::jsonb);$job$
  );
exception when others then
  raise notice 'Loyalty e-mail cron could not be scheduled: %', sqlerrm;
end $$;

notify pgrst, 'reload schema';
