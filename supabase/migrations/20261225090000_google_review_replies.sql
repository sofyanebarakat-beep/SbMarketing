-- Stamup · Google Business Profile, step 11: alerts for new reviews, automatic replies, number of reviews per month.
-- Google's rule: review replies must not be automated "without the user's prior specific and express consent". So they are off
-- by default, only the shop can switch them on (never the Super Admin for a client), and the agreement is dated, logged and
-- tied to one business: changing business or disconnecting ends it.
-- Safe to run more than once. Undo: supabase/rollback/20261225090000_google_review_replies.down.sql (before the one of step 10).

create table if not exists public.client_google_review_settings (
  client_id uuid primary key references public.butcher_profiles(id) on delete cascade,
  notify_email boolean not null default true,
  auto_location_id uuid references public.client_google_locations(id) on delete set null, -- empty: automatic replies off
  auto_min_rating smallint not null default 5 check (auto_min_rating in (4, 5)),           -- lower ratings always need a person
  auto_texts text[] not null default '{}' check (cardinality(auto_texts) <= 3),
  auto_consent_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists client_google_review_settings_location on public.client_google_review_settings (auto_location_id);
alter table public.client_google_review_settings enable row level security;
revoke all on public.client_google_review_settings from public, anon, authenticated;
grant select on public.client_google_review_settings to authenticated;
drop policy if exists "google_client_select" on public.client_google_review_settings;
create policy "google_client_select" on public.client_google_review_settings for select to authenticated using (client_id = (select auth.uid()));

alter table public.client_google_locations add column if not exists reviews_since timestamptz; -- reviews older than this never alert
alter table public.client_google_reviews add column if not exists seen_at timestamptz;
alter table public.client_google_reviews add column if not exists auto_reply_at timestamptz;   -- set before publishing: one attempt only

create or replace function public.save_my_google_review_settings(p_notify_email boolean, p_auto boolean, p_min_rating integer, p_texts text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_client uuid := public._google_require_client(); v_old public.client_google_review_settings; v_texts text[]; v_location uuid;
begin
  select * into v_old from public.client_google_review_settings where client_id = v_client;
  select coalesce(array_agg(btrim(t) order by n), '{}') into v_texts from unnest(p_texts) with ordinality x (t, n) where nullif(btrim(t), '') is not null;
  if cardinality(v_texts) > 3 or exists (select 1 from unnest(v_texts) t where char_length(t) not between 10 and 1000) then raise exception 'invalid_text'; end if;
  if coalesce(p_auto, false) then
    if public._is_admin_view() then raise exception 'admin_view'; end if;
    if cardinality(v_texts) = 0 then raise exception 'text_required'; end if;
    select id into v_location from public.client_google_locations where client_id = v_client and is_primary;
    if v_location is null then raise exception 'location_required'; end if;
  end if;
  insert into public.client_google_review_settings as s (client_id, notify_email, auto_location_id, auto_min_rating, auto_texts, auto_consent_at)
  values (v_client, coalesce(p_notify_email, true), v_location, coalesce(p_min_rating, 5), v_texts, case when v_location is not null then now() end)
  on conflict (client_id) do update set notify_email = excluded.notify_email, auto_location_id = excluded.auto_location_id,
    auto_min_rating = excluded.auto_min_rating, auto_texts = excluded.auto_texts, updated_at = now(),
    auto_consent_at = case when s.auto_location_id = excluded.auto_location_id then s.auto_consent_at else excluded.auto_consent_at end;
  if v_old.auto_location_id is distinct from v_location then
    insert into public.loyalty_audit_logs (establishment_id, actor_id, event_type, metadata)
    values (v_client, v_client, 'google_auto_reply_updated', jsonb_build_object('enabled', v_location is not null, 'min_rating', coalesce(p_min_rating, 5)));
  end if;
  return jsonb_build_object('ok', true, 'auto', v_location is not null);
end $$;

-- Reviews per month and per star, counted when the page is read (Google's data is never saved aggregated).
create or replace function public.google_reviews_by_month(p_client_id uuid default auth.uid())
returns table (month date, star_rating smallint, total bigint) language sql stable security invoker set search_path = public as $$
  select date_trunc('month', r.review_created_at at time zone 'Europe/Paris')::date, r.star_rating, count(*)
  from public.client_google_reviews r join public.client_google_locations l on l.id = r.location_id and l.is_primary
  where r.client_id = p_client_id group by 1, 2 order by 1, 2
$$;

-- ---------- Server only ----------
-- Shops whose latest reviews are read every hour. The complete reading stays once a day.
create or replace function public.google_server_reviews_due(p_limit integer default 50)
returns setof uuid language sql stable security definer set search_path = public as $$
  select c.client_id from public.client_google_connections c join public.client_google_locations p on p.client_id = c.client_id and p.is_primary
  where c.status = 'connected' and public.client_has_feature(c.client_id, 'google_reviews')
    and exists (select 1 from public.client_google_sync_logs l where l.location_id = p.id and l.job = 'reviews_full' and l.status = 'success')
    and not exists (select 1 from public.client_google_sync_logs l where l.location_id = p.id and l.job in ('reviews', 'reviews_full') and l.started_at > now() - interval '50 minutes')
  order by (select max(l.started_at) from public.client_google_sync_logs l where l.location_id = p.id and l.job in ('reviews', 'reviews_full')) limit least(greatest(p_limit, 1), 100)
$$;

create or replace function public.google_server_reviews_begin(p_client_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_loc public.client_google_locations; v_log bigint;
begin
  perform 1 from public.client_google_connections where client_id = p_client_id and status = 'connected' for update;
  if not found or not public.client_has_feature(p_client_id, 'google_reviews') then return null; end if;
  select * into v_loc from public.client_google_locations where client_id = p_client_id and is_primary;
  if v_loc.id is null then return null; end if;
  insert into public.client_google_sync_logs (client_id, location_id, job) values (p_client_id, v_loc.id, 'reviews') returning id into v_log;
  return jsonb_build_object('location_id', v_loc.id, 'account', v_loc.google_account_name, 'location', v_loc.google_location_name, 'log', v_log, 'started_at', now());
end $$;

-- Gives each new review once. "auto" reviews are marked before anything is published, so a crash can never cause a second reply.
-- The first reading of a business only sets the starting point: old reviews neither alert nor get a reply.
create or replace function public.google_server_take_new_reviews(p_location_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_client uuid := public._google_active_location(p_location_id); v_since timestamptz; v_set public.client_google_review_settings; v_out jsonb;
begin
  select reviews_since into v_since from public.client_google_locations where id = p_location_id for update;
  if v_since is null then
    update public.client_google_locations set reviews_since = now() where id = p_location_id;
    update public.client_google_reviews set seen_at = now() where location_id = p_location_id and seen_at is null;
    return '[]'::jsonb;
  end if;
  select * into v_set from public.client_google_review_settings where client_id = v_client;
  with fresh as (
    update public.client_google_reviews r set seen_at = now(),
      auto_reply_at = case when v_set.auto_location_id = p_location_id and r.star_rating >= v_set.auto_min_rating and not r.has_reply
        and r.review_created_at > v_set.auto_consent_at and r.review_created_at > greatest(v_since, now() - interval '7 days') then now() end
    where r.location_id = p_location_id and r.seen_at is null
    returning r.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'google_review_id', google_review_id, 'auto', auto_reply_at is not null,
    'name', case when not is_anonymous then reviewer_name end, 'texts', v_set.auto_texts) order by review_created_at), '[]'::jsonb) into v_out
  from fresh where review_created_at > greatest(v_since, now() - interval '7 days'); -- a very late arrival is not news
  return v_out;
end $$;

-- Still allowed at the very moment of publishing?
create or replace function public.google_server_auto_reply_allowed(p_review_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.client_google_reviews r join public.client_google_review_settings s on s.client_id = r.client_id and s.auto_location_id = r.location_id
    join public.client_google_connections c on c.client_id = r.client_id and c.status = 'connected'
    where r.id = p_review_id and r.auto_reply_at is not null and r.reply_comment is null and public.client_has_feature(r.client_id, 'google_reviews'))
$$;

create or replace function public.google_server_auto_reply_saved(p_review_id uuid, p_text text)
returns void language sql security definer set search_path = public as $$
  update public.client_google_reviews set reply_comment = p_text, reply_updated_at = now(), reply_status = 'pending' where id = p_review_id and reply_comment is null
$$;

-- One alert for a batch. It never contains the review itself. Gives the e-mail address when the shop wants an e-mail.
create or replace function public.google_server_notify_reviews(p_client_id uuid, p_title text, p_body text)
returns text language plpgsql security definer set search_path = public as $$
begin
  insert into public.client_notifications (client_id, title, body, route) values (p_client_id, p_title, p_body, '#reviews');
  return (select u.email from auth.users u where u.id = p_client_id
    and coalesce((select notify_email from public.client_google_review_settings where client_id = p_client_id), true));
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('google_server_reviews_due',
    'google_server_reviews_begin','google_server_take_new_reviews','google_server_auto_reply_allowed','google_server_auto_reply_saved','google_server_notify_reviews') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
revoke all on function public.save_my_google_review_settings(boolean, boolean, integer, text[]), public.google_reviews_by_month(uuid) from public, anon;
grant execute on function public.save_my_google_review_settings(boolean, boolean, integer, text[]), public.google_reviews_by_month(uuid) to authenticated;

notify pgrst, 'reload schema';
