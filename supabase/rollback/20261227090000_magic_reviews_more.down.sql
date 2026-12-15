-- Undoes 20261227090000_magic_reviews_more.sql. Put the previous card, dashboard and e-mail function back first. Customers' messages are lost.
drop function if exists public.my_magic_report();
drop function if exists public.public_loyalty_extras(text, text);
drop function if exists public.public_loyalty_email_consent(text, text, boolean);
drop function if exists public.loyalty_message_alerts();
drop function if exists public.public_loyalty_write(text, text, text);
drop function if exists public.save_my_magic_reviews(boolean, text, integer, boolean, integer, text, boolean, integer, boolean);
create or replace function public.save_my_magic_reviews(p_enabled boolean, p_url text, p_after_visits integer, p_email_enabled boolean, p_delay_days integer, p_message text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_url text := nullif(btrim(coalesce(p_url, '')), ''); v_message text := nullif(btrim(coalesce(p_message, '')), '');
begin
  if v_user is null or not exists (select 1 from public.butcher_profiles where id = v_user) then raise exception 'merchant_auth_required'; end if;
  if v_url is not null and v_url !~ '^https://([a-z0-9-]+\.)*google\.[a-z.]{2,6}/|^https://g\.page/|^https://maps\.app\.goo\.gl/' then raise exception 'invalid_google_review_url'; end if;
  if coalesce(p_enabled, false) and v_url is null then raise exception 'review_url_required'; end if;
  if p_after_visits is null or p_after_visits not between 1 and 50 then raise exception 'invalid_review_threshold'; end if;
  if p_delay_days is null or p_delay_days not between 1 and 7 then raise exception 'invalid_delay'; end if;
  if v_message is not null and char_length(v_message) not between 10 and 400 then raise exception 'invalid_message'; end if;
  update public.butcher_profiles set google_review_url = v_url, updated_at = now() where id = v_user;
  insert into public.loyalty_automation_settings (establishment_id, google_review_enabled, review_after_visits, review_email_enabled, review_delay_minutes, review_message, updated_at)
  values (v_user, coalesce(p_enabled, false), p_after_visits, coalesce(p_email_enabled, false), p_delay_days * 1440, v_message, now())
  on conflict (establishment_id) do update set google_review_enabled = excluded.google_review_enabled, review_after_visits = excluded.review_after_visits,
    review_email_enabled = excluded.review_email_enabled, review_delay_minutes = excluded.review_delay_minutes, review_message = excluded.review_message, updated_at = now();
  -- Switched off: e-mails not sent yet are dropped. They are planned again at the next visit if it is switched back on.
  if not (coalesce(p_enabled, false) and coalesce(p_email_enabled, false)) then
    delete from public.loyalty_email_events where establishment_id = v_user and event_type = 'google_review' and status in ('pending', 'failed');
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public._queue_loyalty_progress_emails()
returns trigger language plpgsql security definer set search_path = public as $$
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
  if v_settings.google_review_enabled and v_settings.review_email_enabled and not new.is_test and new.review_clicked_at is null
     and v_visits>=v_settings.review_after_visits
     and exists(select 1 from public.butcher_profiles where id=new.establishment_id and google_review_url is not null) then
    insert into public.loyalty_email_events(establishment_id,membership_id,event_type,send_after)
    values(new.establishment_id,new.id,'google_review',now()+make_interval(mins=>v_settings.review_delay_minutes)) on conflict do nothing;
  end if;
  return new;
end $$;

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

create or replace function public.public_loyalty_export(p_public_token text, p_member_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_member public.loyalty_memberships; v_shop public.butcher_profiles; v_data jsonb;
begin
  v_member := public._loyalty_member_by_token(p_public_token, p_member_token);
  if v_member.id is null then raise exception 'card_not_found'; end if;
  select * into v_shop from public.butcher_profiles where id = v_member.establishment_id;
  v_data := jsonb_build_object(
    'exported_at', now(),
    'controller', jsonb_build_object('business_name', v_shop.business_name, 'address', v_shop.address,
      'postal_code', v_shop.postal_code, 'city', v_shop.city),
    'processor', 'SB Marketing - https://www.sbmarketing.fr',
    'profile', jsonb_build_object('first_name', v_member.first_name, 'last_name', v_member.last_name,
      'email', v_member.email, 'phone', v_member.phone, 'enrolled_at', v_member.enrolled_at,
      'last_visit_at', v_member.last_visit_at, 'points_balance', v_member.points_balance, 'status', v_member.status),
    'consents', coalesce((select jsonb_agg(jsonb_build_object('type', c.consent_type, 'accepted', c.consent_status,
      'policy_version', c.policy_version, 'recorded_at', c.recorded_at) order by c.recorded_at)
      from public.loyalty_consents c where c.membership_id = v_member.id), '[]'::jsonb),
    'visits', coalesce((select jsonb_agg(jsonb_build_object('date', x.local_visit_date, 'requested_at', x.requested_at,
      'status', x.status, 'approved_at', x.approved_at) order by x.requested_at)
      from public.loyalty_visits x where x.membership_id = v_member.id), '[]'::jsonb),
    'rewards', coalesce((select jsonb_agg(jsonb_build_object('reward', r.reward_snapshot->>'description', 'status', r.status,
      'unlocked_at', r.unlocked_at, 'redeemed_at', r.redeemed_at) order by r.unlocked_at)
      from public.loyalty_rewards r where r.membership_id = v_member.id), '[]'::jsonb),
    'points_history', coalesce((select jsonb_agg(jsonb_build_object('date', t.created_at, 'points', t.points_delta,
      'type', t.transaction_type) order by t.created_at)
      from public.loyalty_point_transactions t where t.membership_id = v_member.id), '[]'::jsonb),
    'emails', coalesce((select jsonb_agg(jsonb_build_object('type', e.event_type, 'status', e.status,
      'created_at', e.created_at, 'sent_at', e.sent_at) order by e.created_at)
      from public.loyalty_email_events e where e.membership_id = v_member.id), '[]'::jsonb)
  );
  insert into public.loyalty_audit_logs(establishment_id,event_type,entity_reference,metadata)
  values (v_member.establishment_id,'customer_data_exported',v_member.id::text,'{}'::jsonb);
  return v_data;
end $$;

create or replace function public.google_server_notify_reviews(p_client_id uuid, p_title text, p_body text)
returns text language plpgsql security definer set search_path = public as $$
begin
  insert into public.client_notifications (client_id, title, body, route) values (p_client_id, p_title, p_body, '#reviews');
  return (select u.email from auth.users u where u.id = p_client_id
    and coalesce((select notify_email from public.client_google_review_settings where client_id = p_client_id), true));
end $$;

revoke all on function public.save_my_magic_reviews(boolean, text, integer, boolean, integer, text) from public, anon, authenticated;
grant execute on function public.save_my_magic_reviews(boolean, text, integer, boolean, integer, text) to authenticated;
drop table if exists public.loyalty_customer_messages;
alter table public.loyalty_email_events drop column if exists channel;
alter table public.loyalty_automation_settings drop column if exists show_google_rating, drop column if exists review_goal_month, drop column if exists review_goal, drop column if exists review_push_enabled;
notify pgrst, 'reload schema';
