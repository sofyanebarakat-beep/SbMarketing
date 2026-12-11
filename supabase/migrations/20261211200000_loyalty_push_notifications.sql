-- Loyalty push notifications: a shop writes an offer, picks an audience among its card holders and sends it now or later.
-- Every message lands in the customer's card ("inbox"); customers who turned notifications on also get a web push
-- on their phone. Sending is done by the loyalty-push Edge Function, run right away and by pg_cron every minute.

create table if not exists public.loyalty_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.loyalty_memberships(id) on delete cascade,
  establishment_id uuid not null references public.butcher_profiles(id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  user_agent text check (char_length(user_agent) <= 300),
  failures integer not null default 0,
  created_at timestamptz not null default now(),
  last_success_at timestamptz
);
create index if not exists loyalty_push_subscriptions_member_idx on public.loyalty_push_subscriptions(membership_id);
alter table public.loyalty_push_subscriptions enable row level security;
revoke all on public.loyalty_push_subscriptions from anon, authenticated;

create table if not exists public.loyalty_push_campaigns (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.butcher_profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 60),
  body text not null check (char_length(trim(body)) between 2 and 200),
  audience text not null check (audience in ('all','top10','inactive30','near_reward','new30')),
  send_at timestamptz not null default now(),
  status text not null default 'scheduled' check (status in ('scheduled','sending','sent','failed','cancelled')),
  recipients integer not null default 0,
  push_targets integer not null default 0,
  delivered integer not null default 0,
  failed integer not null default 0,
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists loyalty_push_campaigns_due_idx on public.loyalty_push_campaigns(status, send_at);
create index if not exists loyalty_push_campaigns_shop_idx on public.loyalty_push_campaigns(establishment_id, created_at desc);
alter table public.loyalty_push_campaigns enable row level security;
revoke all on public.loyalty_push_campaigns from anon, authenticated;

-- One row per customer reached: shown on the card even without push.
create table if not exists public.loyalty_push_messages (
  campaign_id uuid not null references public.loyalty_push_campaigns(id) on delete cascade,
  membership_id uuid not null references public.loyalty_memberships(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (campaign_id, membership_id)
);
create index if not exists loyalty_push_messages_member_idx on public.loyalty_push_messages(membership_id, created_at desc);
alter table public.loyalty_push_messages enable row level security;
revoke all on public.loyalty_push_messages from anon, authenticated;

-- Audience rules, shared by the estimate and the real send.
create or replace function public._loyalty_push_audience(p_establishment_id uuid, p_audience text)
returns table(membership_id uuid) language sql stable security definer set search_path = public as $$
  with m as (
    select m.id, m.enrolled_at, m.last_visit_at, m.points_balance,
      (select count(*) from public.loyalty_visits v where v.membership_id = m.id and v.status = 'approved') as visits
    from public.loyalty_memberships m
    where m.establishment_id = p_establishment_id and m.status = 'active'
  ), req as (
    select coalesce((select v.points_required from public.loyalty_programs p
      join lateral (select x.points_required from public.loyalty_program_versions x where x.program_id = p.id order by x.version_number desc limit 1) v on true
      where p.establishment_id = p_establishment_id limit 1), 10) as n
  ), ranked as (
    select m.*, row_number() over (order by m.visits desc, m.last_visit_at desc nulls last) as rk, count(*) over () as total from m
  )
  select id from ranked where
    p_audience = 'all'
    or (p_audience = 'top10' and visits > 0 and rk <= greatest(1, ceil(total * 0.1)))
    or (p_audience = 'inactive30' and coalesce(last_visit_at, enrolled_at) < now() - interval '30 days')
    or (p_audience = 'near_reward' and points_balance > 0 and points_balance >= (select n from req) - 2)
    or (p_audience = 'new30' and enrolled_at >= now() - interval '30 days')
$$;
revoke all on function public._loyalty_push_audience(uuid, text) from public, anon, authenticated;

-- Shop dashboard: audience sizes, how many have push on, and the history.
create or replace function public.merchant_push_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_shop uuid := auth.uid(); v_aud jsonb := '{}'::jsonb; a text;
begin
  if v_shop is null or not exists (select 1 from public.butcher_profiles where id = v_shop) then raise exception 'forbidden' using errcode = '42501'; end if;
  foreach a in array array['all','top10','inactive30','near_reward','new30'] loop
    v_aud := v_aud || jsonb_build_object(a, (select jsonb_build_object(
      'recipients', count(*),
      'push', count(*) filter (where exists (select 1 from public.loyalty_push_subscriptions s where s.membership_id = x.membership_id)))
      from public._loyalty_push_audience(v_shop, a) x));
  end loop;
  return jsonb_build_object(
    'audiences', v_aud,
    'subscribers', (select count(distinct membership_id) from public.loyalty_push_subscriptions where establishment_id = v_shop),
    'sent_today', (select count(*) from public.loyalty_push_campaigns where establishment_id = v_shop and status <> 'cancelled' and created_at > now() - interval '24 hours'),
    'campaigns', coalesce((select jsonb_agg(to_jsonb(c) - 'establishment_id' order by c.created_at desc)
      from (select * from public.loyalty_push_campaigns where establishment_id = v_shop order by created_at desc limit 30) c), '[]'::jsonb));
end $$;
revoke all on function public.merchant_push_overview() from public, anon;
grant execute on function public.merchant_push_overview() to authenticated;

create or replace function public.merchant_push_create(p_title text, p_body text, p_audience text, p_send_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_shop uuid := auth.uid(); v_id uuid; v_when timestamptz := coalesce(p_send_at, now());
begin
  if v_shop is null or not exists (select 1 from public.butcher_profiles where id = v_shop) then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.loyalty_programs where establishment_id = v_shop and status = 'active') then return jsonb_build_object('error', 'program_not_active'); end if;
  if char_length(trim(coalesce(p_title, ''))) < 2 or char_length(trim(p_title)) > 60 then return jsonb_build_object('error', 'invalid_title'); end if;
  if char_length(trim(coalesce(p_body, ''))) < 2 or char_length(trim(p_body)) > 200 then return jsonb_build_object('error', 'invalid_body'); end if;
  if p_audience not in ('all','top10','inactive30','near_reward','new30') then return jsonb_build_object('error', 'invalid_audience'); end if;
  if v_when < now() - interval '5 minutes' or v_when > now() + interval '60 days' then return jsonb_build_object('error', 'invalid_date'); end if;
  -- Customers are not spammed: 3 messages a day per shop at most.
  if (select count(*) from public.loyalty_push_campaigns where establishment_id = v_shop and status <> 'cancelled' and created_at > now() - interval '24 hours') >= 3 then
    return jsonb_build_object('error', 'daily_limit'); end if;
  if not exists (select 1 from public._loyalty_push_audience(v_shop, p_audience)) then return jsonb_build_object('error', 'empty_audience'); end if;
  insert into public.loyalty_push_campaigns (establishment_id, title, body, audience, send_at)
  values (v_shop, trim(p_title), trim(p_body), p_audience, greatest(v_when, now())) returning id into v_id;
  return jsonb_build_object('id', v_id, 'status', 'scheduled', 'send_at', greatest(v_when, now()));
end $$;
revoke all on function public.merchant_push_create(text, text, text, timestamptz) from public, anon;
grant execute on function public.merchant_push_create(text, text, text, timestamptz) to authenticated;

create or replace function public.merchant_push_cancel(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update public.loyalty_push_campaigns set status = 'cancelled' where id = p_id and establishment_id = auth.uid() and status = 'scheduled';
  if not found then return jsonb_build_object('error', 'not_cancellable'); end if;
  return jsonb_build_object('status', 'cancelled');
end $$;
revoke all on function public.merchant_push_cancel(uuid) from public, anon;
grant execute on function public.merchant_push_cancel(uuid) to authenticated;

-- Used by the Edge Function (service role): takes due campaigns, fills the inbox and returns who to push.
create or replace function public._loyalty_push_claim(p_limit integer default 5)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c record; v_out jsonb := '[]'::jsonb; v_count integer;
begin
  for c in
    update public.loyalty_push_campaigns set status = 'sending'
    where id in (select id from public.loyalty_push_campaigns where status = 'scheduled' and send_at <= now() order by send_at limit p_limit for update skip locked)
    returning *
  loop
    insert into public.loyalty_push_messages (campaign_id, membership_id)
    select c.id, a.membership_id from public._loyalty_push_audience(c.establishment_id, c.audience) a on conflict do nothing;
    get diagnostics v_count = row_count;
    update public.loyalty_push_campaigns set recipients = v_count where id = c.id;
    v_out := v_out || jsonb_build_object(
      'id', c.id, 'title', c.title, 'body', c.body,
      'business_name', (select business_name from public.butcher_profiles where id = c.establishment_id),
      'public_token', (select public_token from public.loyalty_programs where establishment_id = c.establishment_id limit 1),
      'subscriptions', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
        from public.loyalty_push_subscriptions s join public.loyalty_push_messages pm on pm.membership_id = s.membership_id and pm.campaign_id = c.id), '[]'::jsonb));
  end loop;
  return v_out;
end $$;
revoke all on function public._loyalty_push_claim(integer) from public, anon, authenticated;

create or replace function public._loyalty_push_done(p_id uuid, p_targets integer, p_delivered integer, p_failed integer, p_ok uuid[], p_gone uuid[], p_error text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.loyalty_push_campaigns set status = case when p_error is null then 'sent' else 'failed' end,
    push_targets = p_targets, delivered = p_delivered, failed = p_failed, error = left(p_error, 300), sent_at = now() where id = p_id;
  update public.loyalty_push_subscriptions set last_success_at = now(), failures = 0 where id = any(coalesce(p_ok, '{}'));
  delete from public.loyalty_push_subscriptions where id = any(coalesce(p_gone, '{}'));
end $$;
revoke all on function public._loyalty_push_done(uuid, integer, integer, integer, uuid[], uuid[], text) from public, anon, authenticated;

-- Public card (the phone's secret member token is the key).
create or replace function public.public_loyalty_push_subscribe(p_public_token text, p_member_token text, p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_m public.loyalty_memberships;
begin
  select m.* into v_m from public.loyalty_programs p
  join public.loyalty_memberships m on m.establishment_id = p.establishment_id and m.member_token = p_member_token
  where p.public_token = p_public_token and p.status in ('active','suspended');
  if v_m.id is null then return jsonb_build_object('error', 'card_not_found'); end if;
  if coalesce(p_endpoint, '') !~ '^https://' or char_length(p_endpoint) > 1000 or char_length(coalesce(p_p256dh, '')) not between 20 and 200 or char_length(coalesce(p_auth, '')) not between 8 and 100 then
    return jsonb_build_object('error', 'invalid_subscription'); end if;
  if (select count(*) from public.loyalty_push_subscriptions where membership_id = v_m.id) >= 5 then
    delete from public.loyalty_push_subscriptions where id = (select id from public.loyalty_push_subscriptions where membership_id = v_m.id order by created_at limit 1);
  end if;
  insert into public.loyalty_push_subscriptions (membership_id, establishment_id, endpoint, p256dh, auth, user_agent)
  values (v_m.id, v_m.establishment_id, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update set membership_id = excluded.membership_id, establishment_id = excluded.establishment_id,
    p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent, failures = 0;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.public_loyalty_push_subscribe(text, text, text, text, text, text) from public;
grant execute on function public.public_loyalty_push_subscribe(text, text, text, text, text, text) to anon, authenticated;

create or replace function public.public_loyalty_push_unsubscribe(p_public_token text, p_member_token text, p_endpoint text)
returns jsonb language sql security definer set search_path = public as $$
  with d as (delete from public.loyalty_push_subscriptions s using public.loyalty_programs p, public.loyalty_memberships m
    where p.public_token = p_public_token and m.establishment_id = p.establishment_id and m.member_token = p_member_token
      and s.membership_id = m.id and s.endpoint = p_endpoint returning 1)
  select jsonb_build_object('ok', true, 'removed', (select count(*) from d))
$$;
revoke all on function public.public_loyalty_push_unsubscribe(text, text, text) from public;
grant execute on function public.public_loyalty_push_unsubscribe(text, text, text) to anon, authenticated;

-- The last messages the shop sent to this card (30 days).
create or replace function public.public_loyalty_inbox(p_public_token text, p_member_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'body', c.body, 'sent_at', coalesce(c.sent_at, pm.created_at)) order by pm.created_at desc), '[]'::jsonb)
  from public.loyalty_programs p
  join public.loyalty_memberships m on m.establishment_id = p.establishment_id and m.member_token = p_member_token
  join lateral (select * from public.loyalty_push_messages x where x.membership_id = m.id and x.created_at > now() - interval '30 days' order by x.created_at desc limit 5) pm on true
  join public.loyalty_push_campaigns c on c.id = pm.campaign_id
  where p.public_token = p_public_token
$$;
revoke all on function public.public_loyalty_inbox(text, text) from public;
grant execute on function public.public_loyalty_inbox(text, text) to anon, authenticated;

notify pgrst, 'reload schema';
