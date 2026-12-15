-- Stamup · Magic Avis, second part: next-day message on the phone (e-mail as a fallback), review page when a reward is used,
-- e-mail switch on the card, message to the shop, monthly goal, results, and Google rating on the sign-up page.
-- Safe to run more than once. Undo: supabase/rollback/20261227090000_magic_reviews_more.down.sql (before the one of 20261226090000)

alter table public.loyalty_automation_settings
  add column if not exists review_push_enabled boolean not null default true,
  add column if not exists review_goal integer check (review_goal between 1 and 500),
  add column if not exists review_goal_month date,                        -- month whose goal was already announced
  add column if not exists show_google_rating boolean not null default false; -- only the shop can make its rating public
alter table public.loyalty_email_events add column if not exists channel text check (channel in ('email', 'push'));
update public.loyalty_email_events set channel = 'email' where status = 'sent' and channel is null;

-- ---------- Message of a customer to the shop ----------
create table if not exists public.loyalty_customer_messages (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.butcher_profiles(id) on delete cascade,
  membership_id uuid not null references public.loyalty_memberships(id) on delete cascade,
  body text not null check (char_length(body) between 2 and 1000),
  read_at timestamptz,
  alerted_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists loyalty_customer_messages_shop on public.loyalty_customer_messages (establishment_id, created_at desc);
create index if not exists loyalty_customer_messages_member on public.loyalty_customer_messages (membership_id, created_at);
alter table public.loyalty_customer_messages enable row level security;
revoke all on public.loyalty_customer_messages from public, anon, authenticated;
grant select, update (read_at), delete on public.loyalty_customer_messages to authenticated;
drop policy if exists "Owners read customer messages" on public.loyalty_customer_messages;
create policy "Owners read customer messages" on public.loyalty_customer_messages for select to authenticated using (establishment_id = (select auth.uid()));
drop policy if exists "Owners mark customer messages" on public.loyalty_customer_messages;
create policy "Owners mark customer messages" on public.loyalty_customer_messages for update to authenticated using (establishment_id = (select auth.uid())) with check (establishment_id = (select auth.uid()));
drop policy if exists "Owners delete customer messages" on public.loyalty_customer_messages;
create policy "Owners delete customer messages" on public.loyalty_customer_messages for delete to authenticated using (establishment_id = (select auth.uid()));

create or replace function public.public_loyalty_write(p_public_token text, p_member_token text, p_body text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_member public.loyalty_memberships; v_body text := btrim(coalesce(p_body, ''));
begin
  v_member := public._loyalty_member_by_token(p_public_token, p_member_token);
  if v_member.id is null then return jsonb_build_object('error', 'card_not_found'); end if;
  if char_length(v_body) not between 2 and 1000 then return jsonb_build_object('error', 'invalid_message'); end if;
  perform 1 from public.loyalty_memberships where id = v_member.id for update; -- two sends at once still count as two
  if (select count(*) from public.loyalty_customer_messages where membership_id = v_member.id and created_at > now() - interval '24 hours') >= 3 then return jsonb_build_object('error', 'daily_limit'); end if;
  insert into public.loyalty_customer_messages (establishment_id, membership_id, body) values (v_member.establishment_id, v_member.id, v_body);
  insert into public.client_notifications (client_id, kind, title, body, route)
  values (v_member.establishment_id, 'customer_message', 'Message d’un client', coalesce(nullif(v_member.first_name, ''), 'Un client') || ' vous a écrit depuis sa carte de fidélité.', '#magic');
  return jsonb_build_object('ok', true);
end $$;

-- Server only: shops with messages not announced yet. One e-mail for all of them, without their content.
create or replace function public.loyalty_message_alerts()
returns table (email text, business_name text, total bigint) language sql security definer set search_path = public as $$
  with fresh as (update public.loyalty_customer_messages set alerted_at = now() where alerted_at is null returning establishment_id)
  select u.email::text, b.business_name, count(*) from fresh f join auth.users u on u.id = f.establishment_id join public.butcher_profiles b on b.id = f.establishment_id
  where u.email is not null group by 1, 2
$$;

-- ---------- Card: e-mail switch, reward just used, Google rating ----------
create or replace function public.public_loyalty_email_consent(p_public_token text, p_member_token text, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_member public.loyalty_memberships; v_on boolean := coalesce(p_on, false);
begin
  v_member := public._loyalty_member_by_token(p_public_token, p_member_token);
  if v_member.id is null or v_member.email is null then return jsonb_build_object('error', 'card_not_found'); end if;
  update public.loyalty_consents set consent_status = v_on, recorded_at = now(), policy_version = '2026-12-16' where membership_id = v_member.id and consent_type = 'email_marketing';
  if not found then insert into public.loyalty_consents (membership_id, consent_type, consent_status, policy_version) values (v_member.id, 'email_marketing', v_on, '2026-12-16'); end if;
  if not v_on then update public.loyalty_email_events set status = 'cancelled' where membership_id = v_member.id and event_type <> 'google_review' and status in ('pending', 'failed'); end if;
  return jsonb_build_object('ok', true, 'email_ok', v_on);
end $$;

create or replace function public.public_loyalty_extras(p_public_token text, p_member_token text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_shop uuid; v_member public.loyalty_memberships; v_out jsonb := '{}'; v_rating jsonb;
begin
  select establishment_id into v_shop from public.loyalty_programs where public_token = p_public_token and status in ('active', 'suspended');
  if v_shop is null then return v_out; end if;
  select jsonb_build_object('average', s.average_rating, 'total', s.total_reviews) into v_rating
  from public.client_google_locations l join public.client_google_connections c on c.id = l.connection_id and c.status = 'connected'
    join lateral (select * from public.client_google_reputation_snapshots x where x.location_id = l.id and x.fetched_at > now() - interval '30 days' order by x.snapshot_date desc limit 1) s on true
  where l.client_id = v_shop and l.is_primary and s.average_rating is not null and s.total_reviews > 0 and public.client_has_feature(v_shop, 'google_reviews')
    and exists (select 1 from public.loyalty_automation_settings where establishment_id = v_shop and show_google_rating);
  if v_rating is not null then v_out := jsonb_build_object('rating', v_rating); end if;
  v_member := public._loyalty_member_by_token(p_public_token, p_member_token);
  if v_member.id is null then return v_out; end if;
  return v_out || jsonb_build_object('has_email', v_member.email is not null, 'review_opened', v_member.review_clicked_at is not null,
    'email_ok', exists (select 1 from public.loyalty_consents where membership_id = v_member.id and consent_type = 'email_marketing' and consent_status),
    'reward_used_at', (select max(redeemed_at) from public.loyalty_rewards where membership_id = v_member.id and status = 'redeemed' and not is_test and redeemed_at > now() - interval '24 hours'));
end $$;

-- ---------- Settings ----------
-- The three new values are optional: a page opened before this version still saves.
drop function if exists public.save_my_magic_reviews(boolean, text, integer, boolean, integer, text);
create or replace function public.save_my_magic_reviews(p_enabled boolean, p_url text, p_after_visits integer, p_email_enabled boolean, p_delay_days integer, p_message text,
  p_push_enabled boolean default null, p_goal integer default null, p_show_rating boolean default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_url text := nullif(btrim(coalesce(p_url, '')), ''); v_message text := nullif(btrim(coalesce(p_message, '')), '');
begin
  if v_user is null or not exists (select 1 from public.butcher_profiles where id = v_user) then raise exception 'merchant_auth_required'; end if;
  if v_url is not null and v_url !~ '^https://([a-z0-9-]+\.)*google\.[a-z.]{2,6}/|^https://g\.page/|^https://maps\.app\.goo\.gl/' then raise exception 'invalid_google_review_url'; end if;
  if coalesce(p_enabled, false) and v_url is null then raise exception 'review_url_required'; end if;
  if p_after_visits is null or p_after_visits not between 1 and 50 then raise exception 'invalid_review_threshold'; end if;
  if p_delay_days is null or p_delay_days not between 1 and 7 then raise exception 'invalid_delay'; end if;
  if v_message is not null and char_length(v_message) not between 10 and 400 then raise exception 'invalid_message'; end if;
  if p_goal is not null and p_goal not between 0 and 500 then raise exception 'invalid_goal'; end if;
  update public.butcher_profiles set google_review_url = v_url, updated_at = now() where id = v_user;
  insert into public.loyalty_automation_settings (establishment_id, google_review_enabled, review_after_visits, review_email_enabled, review_delay_minutes, review_message, updated_at)
  values (v_user, coalesce(p_enabled, false), p_after_visits, coalesce(p_email_enabled, false), p_delay_days * 1440, v_message, now())
  on conflict (establishment_id) do update set google_review_enabled = excluded.google_review_enabled, review_after_visits = excluded.review_after_visits,
    review_email_enabled = excluded.review_email_enabled, review_delay_minutes = excluded.review_delay_minutes, review_message = excluded.review_message, updated_at = now();
  update public.loyalty_automation_settings set review_push_enabled = coalesce(p_push_enabled, review_push_enabled),
    review_goal_month = case when p_goal is not null and nullif(p_goal, 0) is distinct from review_goal then null else review_goal_month end,
    review_goal = case when p_goal is null then review_goal else nullif(p_goal, 0) end, -- 0: no goal
    show_google_rating = case when public._is_admin_view() then show_google_rating else coalesce(p_show_rating, show_google_rating) end
  where establishment_id = v_user;
  -- Switched off: messages not sent yet are dropped. They are planned again at the next visit if it is switched back on.
  if not coalesce(p_enabled, false) or not (coalesce(p_email_enabled, false) or (select review_push_enabled from public.loyalty_automation_settings where establishment_id = v_user)) then
    delete from public.loyalty_email_events where establishment_id = v_user and event_type = 'google_review' and status in ('pending', 'failed');
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public._queue_loyalty_progress_emails()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_agreed boolean; v_required integer; v_settings public.loyalty_automation_settings; v_cycle integer; v_visits integer;
begin
  if new.points_balance=old.points_balance or new.email is null then return new; end if;
  v_agreed:=exists(select 1 from public.loyalty_consents where membership_id=new.id and consent_type='email_marketing' and consent_status);
  select v.points_required into v_required from public.loyalty_programs p
    join lateral(select points_required from public.loyalty_program_versions where program_id=p.id order by version_number desc limit 1)v on true
    where p.establishment_id=new.establishment_id;
  if v_required is null then return new; end if;
  insert into public.loyalty_automation_settings(establishment_id) values(new.establishment_id) on conflict do nothing;
  select * into v_settings from public.loyalty_automation_settings where establishment_id=new.establishment_id;
  v_cycle:=(select count(*)::integer from public.loyalty_rewards where membership_id=new.id);
  v_visits:=(select count(*)::integer from public.loyalty_visits where membership_id=new.id and status='approved' and not is_test);
  if v_agreed and new.points_balance=v_required-2 and v_settings.near_reward_enabled then
    insert into public.loyalty_email_events(establishment_id,membership_id,event_type,cycle)
    values(new.establishment_id,new.id,'near_reward',v_cycle) on conflict do nothing;
  end if;
  if v_agreed and new.points_balance>=v_required and v_settings.reward_unlocked_enabled then
    insert into public.loyalty_email_events(establishment_id,membership_id,event_type,cycle)
    values(new.establishment_id,new.id,'reward_unlocked',v_cycle) on conflict do nothing;
  end if;
  if v_settings.google_review_enabled and (v_settings.review_push_enabled or v_settings.review_email_enabled and v_agreed) and not new.is_test and new.review_clicked_at is null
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
  if v_settings.welcome_enabled and v_member.enrolled_at > now() - interval '1 hour' then -- switched on later from the card: no welcome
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
    'messages', coalesce((select jsonb_agg(jsonb_build_object('text', w.body, 'created_at', w.created_at) order by w.created_at)
      from public.loyalty_customer_messages w where w.membership_id = v_member.id), '[]'::jsonb),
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
  -- Monthly goal: announced once, the first time the new reviews reach it.
  with reached as (
    update public.loyalty_automation_settings s set review_goal_month = date_trunc('month', now() at time zone 'Europe/Paris')::date
    where s.establishment_id = p_client_id and s.review_goal is not null and s.review_goal_month is distinct from date_trunc('month', now() at time zone 'Europe/Paris')::date
      and s.review_goal <= (select count(*) from public.client_google_reviews r join public.client_google_locations l on l.id = r.location_id and l.is_primary
        where r.client_id = p_client_id and date_trunc('month', r.review_created_at at time zone 'Europe/Paris') = date_trunc('month', now() at time zone 'Europe/Paris'))
    returning s.review_goal)
  insert into public.client_notifications (client_id, kind, title, body, route)
  select p_client_id, 'google_goal', 'Objectif du mois atteint', 'Bravo ! Vous avez reçu ' || review_goal || ' avis Google ce mois-ci.', '#magic' from reached;
  return (select u.email from auth.users u where u.id = p_client_id
    and coalesce((select notify_email from public.client_google_review_settings where client_id = p_client_id), true));
end $$;

-- ---------- Results, counted when the page is read ----------
-- Uses the reader's own rights: in an opened space, Google figures stay hidden unless the shop shares them.
create or replace function public.my_magic_report()
returns jsonb language plpgsql stable security invoker set search_path = public as $$
declare v_shop uuid := auth.uid(); v_now date := date_trunc('month', now() at time zone 'Europe/Paris')::date; v_google boolean; v_after integer; v_out jsonb; v_total integer;
begin
  if v_shop is null then raise exception 'merchant_auth_required'; end if;
  v_google := public._google_may_read() and exists (select 1 from public.client_google_locations where client_id = v_shop and is_primary);
  v_after := coalesce((select review_after_visits from public.loyalty_automation_settings where establishment_id = v_shop), 1);
  if v_google then v_total := (public.google_reputation_summary(v_shop) ->> 'total_reviews')::integer; end if;
  with visits as (
    select membership_id, local_visit_date d, row_number() over (partition by membership_id order by local_visit_date, requested_at) n
    from public.loyalty_visits where establishment_id = v_shop and status = 'approved' and not is_test),
  reviews as (
    select (r.review_created_at at time zone 'Europe/Paris')::date d from public.client_google_reviews r join public.client_google_locations l on l.id = r.location_id and l.is_primary
    where v_google and r.client_id = v_shop),
  sent as (select membership_id, channel, (sent_at at time zone 'Europe/Paris')::date d from public.loyalty_email_events where establishment_id = v_shop and event_type = 'google_review' and status = 'sent')
  select jsonb_build_object('google', v_google, 'total', v_total, 'read', (select count(*) from reviews), 'first_review', (select min(d) from reviews),
    'months', (select jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'),
        'visits', (select count(*) from visits where d >= m and d < m + interval '1 month'),
        'reviews', (select count(*) from reviews where d >= m and d < m + interval '1 month')) order by m)
      from generate_series(v_now - interval '11 months', v_now, interval '1 month') m),
    'asked', (select count(distinct membership_id) from (select membership_id from visits where n >= v_after and d >= v_now union all select membership_id from sent where d >= v_now) x),
    'opened', (select count(*) from public.loyalty_memberships where establishment_id = v_shop and not is_test and review_clicked_at >= v_now::timestamp at time zone 'Europe/Paris'),
    'planned', (select count(*) from public.loyalty_email_events where establishment_id = v_shop and event_type = 'google_review' and status in ('pending', 'processing')),
    'sent_push', (select count(*) from sent where channel = 'push'), 'sent_email', (select count(*) from sent where channel = 'email')) into v_out;
  return v_out;
end $$;

revoke all on function public.public_loyalty_write(text, text, text), public.loyalty_message_alerts(), public.public_loyalty_email_consent(text, text, boolean), public.public_loyalty_extras(text, text),
  public.save_my_magic_reviews(boolean, text, integer, boolean, integer, text, boolean, integer, boolean), public.my_magic_report() from public, anon, authenticated;
grant execute on function public.public_loyalty_write(text, text, text), public.public_loyalty_email_consent(text, text, boolean), public.public_loyalty_extras(text, text) to anon, authenticated;
grant execute on function public.save_my_magic_reviews(boolean, text, integer, boolean, integer, text, boolean, integer, boolean), public.my_magic_report() to authenticated;
grant execute on function public.loyalty_message_alerts() to service_role;

notify pgrst, 'reload schema';
