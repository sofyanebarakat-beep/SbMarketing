-- Stamup · Google Business Profile, step 2: tables, security and retention. No Google call and no OAuth here.
-- Paid access stays client_feature_access.google_reviews. Manual monthly figures stay in client_google_reviews_metrics.
-- Safe to run more than once. Undo: supabase/rollback/20261216090000_google_business_profile.down.sql
--
-- Google's policy: API content is stored 30 days at most and is not aggregated in storage. So rows expire
-- (_google_purge_expired) and response statistics are calculated when they are read, never saved.

-- ============================================================================
-- 1. TABLES
-- ============================================================================
create table if not exists public.client_google_connections (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null unique references public.butcher_profiles(id) on delete cascade,
  google_account_id text not null check (char_length(google_account_id) between 1 and 120),
  google_account_email text check (char_length(google_account_email) <= 254),
  scopes text[] not null default '{}',
  status text not null default 'connected' check (status in ('connected','reconnect_required','revoke_pending')),
  token_secret_id uuid,                              -- id in Supabase Vault; the token itself is never in this table
  share_with_stamup boolean not null default false,  -- the shop lets Stamup see its reviews and statistics
  share_updated_at timestamptz,
  deactivated_at timestamptz,                        -- paid module switched off; data goes after 7 days
  connected_at timestamptz not null default now(),
  last_error_code text check (last_error_code ~ '^[a-z0-9_]{1,60}$'),
  updated_at timestamptz not null default now(),
  unique (id, client_id)
);

create table if not exists public.client_google_locations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,
  connection_id uuid not null,
  google_account_name text not null check (google_account_name ~ '^accounts/[0-9]+$'),
  google_location_name text not null check (google_location_name ~ '^locations/[0-9]+$'),
  title text,
  address text,
  is_service_area boolean not null default false,    -- goes to its customers: the address can be empty
  service_area text,
  phone text,
  website_url text,
  category text,
  place_id text,
  maps_url text,
  review_url text,
  is_verified boolean not null default false,
  is_selected boolean not null default false,
  is_primary boolean not null default false,
  fetched_at timestamptz not null default now(),
  last_sync_at timestamptz,
  last_error_code text check (last_error_code ~ '^[a-z0-9_]{1,60}$'),
  created_at timestamptz not null default now(),
  unique (client_id, google_location_name),
  unique (id, client_id),
  check (is_selected or not is_primary),
  foreign key (connection_id, client_id) references public.client_google_connections (id, client_id) on delete cascade
);
create unique index if not exists client_google_locations_one_primary on public.client_google_locations (client_id) where is_primary;
create index if not exists client_google_locations_connection on public.client_google_locations (connection_id, client_id);

-- (location_id, client_id) always points to a location of the same shop: a row cannot land in another shop.
create table if not exists public.client_google_reviews (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,
  location_id uuid not null,
  google_review_id text not null check (char_length(google_review_id) between 1 and 300),
  reviewer_name text,
  is_anonymous boolean not null default false,
  star_rating smallint not null check (star_rating between 1 and 5),
  comment text,
  review_created_at timestamptz not null,
  review_updated_at timestamptz not null,
  reply_comment text,
  reply_updated_at timestamptz,
  reply_status text check (reply_status in ('pending','approved','rejected')),
  has_reply boolean generated always as (reply_comment is not null) stored,
  fetched_at timestamptz not null default now(),
  unique (location_id, google_review_id),
  foreign key (location_id, client_id) references public.client_google_locations (id, client_id) on delete cascade
);
create index if not exists client_google_reviews_page on public.client_google_reviews (client_id, review_created_at desc, id desc);
create index if not exists client_google_reviews_location_page on public.client_google_reviews (location_id, review_created_at desc, id desc);
create index if not exists client_google_reviews_unanswered on public.client_google_reviews (location_id, review_created_at desc, id desc) where not has_reply;
create index if not exists client_google_reviews_expiry on public.client_google_reviews (fetched_at);

create table if not exists public.client_google_metrics_daily (
  client_id uuid not null,
  location_id uuid not null,
  metric_date date not null,
  metric text not null check (metric in (
    'BUSINESS_IMPRESSIONS_DESKTOP_MAPS','BUSINESS_IMPRESSIONS_DESKTOP_SEARCH',
    'BUSINESS_IMPRESSIONS_MOBILE_MAPS','BUSINESS_IMPRESSIONS_MOBILE_SEARCH',
    'CALL_CLICKS','WEBSITE_CLICKS','BUSINESS_DIRECTION_REQUESTS')),
  value bigint not null check (value >= 0),           -- a day without data from Google has no row, not a 0
  fetched_at timestamptz not null default now(),
  primary key (location_id, metric, metric_date),
  foreign key (location_id, client_id) references public.client_google_locations (id, client_id) on delete cascade
);
create index if not exists client_google_metrics_daily_client on public.client_google_metrics_daily (client_id, metric_date desc);
create index if not exists client_google_metrics_daily_expiry on public.client_google_metrics_daily (fetched_at);

-- Rating and total exactly as Google gave them that day.
create table if not exists public.client_google_reputation_snapshots (
  client_id uuid not null,
  location_id uuid not null,
  snapshot_date date not null,
  average_rating numeric(3,2) check (average_rating between 1 and 5), -- empty when the profile has no review
  total_reviews integer not null check (total_reviews >= 0),
  fetched_at timestamptz not null default now(),
  primary key (location_id, snapshot_date),
  check (total_reviews = 0 or average_rating is not null),
  foreign key (location_id, client_id) references public.client_google_locations (id, client_id) on delete cascade
);
create index if not exists client_google_reputation_snapshots_client on public.client_google_reputation_snapshots (client_id, snapshot_date desc);
create index if not exists client_google_reputation_snapshots_expiry on public.client_google_reputation_snapshots (fetched_at);

-- Codes only: no Google message, review text or token is ever written here.
create table if not exists public.client_google_sync_logs (
  id bigint generated always as identity primary key,
  client_id uuid not null references public.butcher_profiles(id) on delete cascade,
  location_id uuid references public.client_google_locations(id) on delete set null,
  job text not null check (job in ('locations','reviews','reviews_full','metrics','reputation')),
  trigger_source text not null default 'schedule' check (trigger_source in ('schedule','manual','notification')),
  status text not null default 'running' check (status in ('running','success','error')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  items_count integer not null default 0 check (items_count >= 0),
  api_calls integer not null default 0 check (api_calls >= 0),
  error_code text check (error_code ~ '^[a-z0-9_]{1,60}$'),
  check ((status = 'running') = (finished_at is null)),
  check ((status = 'error') = (error_code is not null))
);
create index if not exists client_google_sync_logs_client on public.client_google_sync_logs (client_id, started_at desc);
create index if not exists client_google_sync_logs_location on public.client_google_sync_logs (location_id);
create index if not exists client_google_sync_logs_started on public.client_google_sync_logs (started_at);

-- ============================================================================
-- 2. WHO CAN READ (nobody writes from a browser)
-- ============================================================================
-- Shops whose reviews and statistics the signed-in Super Admin may see. Empty for everybody else.
create or replace function public._google_shared_clients()
returns setof uuid language sql stable security definer set search_path = public as $$
  select c.client_id from public.client_google_connections c
  where public.is_platform_admin() and c.share_with_stamup and public.client_has_feature(c.client_id, 'google_reviews')
$$;
revoke all on function public._google_shared_clients() from public, anon;
grant execute on function public._google_shared_clients() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['client_google_connections','client_google_locations','client_google_reviews',
    'client_google_metrics_daily','client_google_reputation_snapshots','client_google_sync_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    -- Supabase opens new tables to the API roles by default: close them, then open reading only.
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    if t <> 'client_google_connections' then execute format('grant select on public.%I to authenticated', t); end if;
    execute format('drop policy if exists "google_client_select" on public.%I', t);
    execute format('create policy "google_client_select" on public.%I for select to authenticated using (
      client_id = (select auth.uid()) and (select public.client_has_feature((select auth.uid()), ''google_reviews'')))', t);
    execute format('drop policy if exists "google_admin_select" on public.%I', t);
    if t in ('client_google_connections','client_google_locations','client_google_sync_logs') then
      execute format('create policy "google_admin_select" on public.%I for select to authenticated using ((select public.is_platform_admin()))', t);
    else
      execute format('create policy "google_admin_select" on public.%I for select to authenticated using (client_id in (select public._google_shared_clients()))', t);
    end if;
  end loop;
end $$;
-- Every column except token_secret_id. The dashboards must name the columns they read.
grant select (id, client_id, google_account_email, status, share_with_stamup, share_updated_at, deactivated_at,
  connected_at, last_error_code, updated_at) on public.client_google_connections to authenticated;

-- ============================================================================
-- 3. ACTIONS OF THE SHOP
-- ============================================================================
create or replace function public._google_require_client()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'auth_required'; end if;
  if not public.client_has_feature(v_user, 'google_reviews') then raise exception 'feature_not_enabled'; end if;
  return v_user;
end $$;
revoke all on function public._google_require_client() from public, anon, authenticated;

-- Chooses the businesses to follow and the main one. Data of a business no longer followed is deleted.
create or replace function public.save_my_google_locations(p_selected uuid[], p_primary uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_client uuid := public._google_require_client(); v_ids uuid[];
begin
  select array_agg(distinct x) into v_ids from unnest(p_selected) x where x is not null;
  if v_ids is null then raise exception 'location_required'; end if;
  if p_primary is null or not p_primary = any (v_ids) then raise exception 'invalid_primary_location'; end if;
  perform 1 from public.client_google_connections where client_id = v_client for update;
  if (select count(*) from public.client_google_locations where client_id = v_client and id = any (v_ids)) <> cardinality(v_ids) then
    raise exception 'location_not_found';
  end if;
  update public.client_google_locations set is_primary = false where client_id = v_client and is_primary and id <> p_primary;
  update public.client_google_locations set is_selected = id = any (v_ids), is_primary = (id = p_primary),
    last_sync_at = case when id = any (v_ids) then last_sync_at end
  where client_id = v_client;
  delete from public.client_google_reviews r using public.client_google_locations l where l.id = r.location_id and l.client_id = v_client and not l.is_selected;
  delete from public.client_google_metrics_daily m using public.client_google_locations l where l.id = m.location_id and l.client_id = v_client and not l.is_selected;
  delete from public.client_google_reputation_snapshots s using public.client_google_locations l where l.id = s.location_id and l.client_id = v_client and not l.is_selected;
  insert into public.loyalty_audit_logs (establishment_id, actor_id, event_type, metadata)
  values (v_client, v_client, 'google_locations_updated', jsonb_build_object('selected', cardinality(v_ids)));
  return jsonb_build_object('ok', true, 'selected', cardinality(v_ids));
end $$;

-- The shop's agreement for Stamup to see its reviews and statistics. Can be withdrawn at any time.
create or replace function public.save_my_google_sharing(p_share boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_client uuid := public._google_require_client();
begin
  update public.client_google_connections set share_with_stamup = coalesce(p_share, false), share_updated_at = now(), updated_at = now()
  where client_id = v_client;
  if not found then raise exception 'google_not_connected'; end if;
  insert into public.loyalty_audit_logs (establishment_id, actor_id, event_type, metadata)
  values (v_client, v_client, 'google_sharing_updated', jsonb_build_object('share', coalesce(p_share, false)));
  return jsonb_build_object('ok', true, 'share_with_stamup', coalesce(p_share, false));
end $$;

-- "Demander l'activation": a free request in the Super Admin's existing request list. It activates nothing by itself.
create or replace function public.client_request_google_module()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_id uuid; v_title constant text := 'Activer le module Avis Google';
begin
  if v_user is null then raise exception 'auth_required'; end if;
  if not exists (select 1 from public.butcher_profiles where id = v_user)
     or exists (select 1 from public.client_staff_members where staff_user_id = v_user) then raise exception 'owner_required'; end if;
  if public.client_has_feature(v_user, 'google_reviews') then return jsonb_build_object('ok', true, 'already_enabled', true); end if;
  perform pg_advisory_xact_lock(hashtextextended('google_module:' || v_user::text, 0)); -- two clicks make one request
  select id into v_id from public.client_credit_requests
  where client_id = v_user and title = v_title and status in ('pending','in_progress','in_review') limit 1;
  if v_id is not null then return jsonb_build_object('ok', true, 'already_requested', true, 'request_id', v_id); end if;
  insert into public.client_credit_requests (client_id, title, category, description, status, credits_cost, credits_charged, created_by)
  values (v_user, v_title, 'seo_update', 'Demande d’activation du module payant Avis Google & Réputation.', 'pending', 0, false, v_user)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'already_requested', false, 'request_id', v_id);
end $$;

-- ============================================================================
-- 4. READING, SHARED BY BOTH DASHBOARDS (the policies above decide what each one sees)
-- ============================================================================
-- One page of reviews, newest first. Next page: pass the review_created_at and id of the last row received.
create or replace function public.google_reviews_page(
  p_client_id uuid default auth.uid(), p_location_id uuid default null, p_ratings integer[] default null,
  p_has_reply boolean default null, p_since timestamptz default null, p_search text default null,
  p_before timestamptz default null, p_before_id uuid default null, p_limit integer default 20
) returns table (id uuid, location_id uuid, reviewer_name text, is_anonymous boolean, star_rating smallint, comment text,
  review_created_at timestamptz, review_updated_at timestamptz, reply_comment text, reply_updated_at timestamptz, reply_status text, has_reply boolean)
language sql stable security invoker set search_path = public as $$
  select r.id, r.location_id, r.reviewer_name, r.is_anonymous, r.star_rating, r.comment, r.review_created_at, r.review_updated_at,
    r.reply_comment, r.reply_updated_at, r.reply_status, r.has_reply
  from public.client_google_reviews r
  where r.client_id = p_client_id
    and (p_location_id is null or r.location_id = p_location_id)
    and (p_ratings is null or r.star_rating = any (p_ratings))
    and (p_has_reply is null or r.has_reply = p_has_reply)
    and (p_since is null or r.review_created_at >= p_since)
    and (nullif(btrim(p_search), '') is null or strpos(lower(coalesce(r.comment, '') || ' ' || coalesce(r.reviewer_name, '')), lower(btrim(p_search))) > 0)
    and (p_before is null or (r.review_created_at, r.id) < (p_before, coalesce(p_before_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  order by r.review_created_at desc, r.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
$$;

-- Figures of one business (the main one by default). "source" says where they come from; the two are never mixed:
-- google (connected shop, even while the first synchronization has not brought anything yet), manual or none.
create or replace function public.google_reputation_summary(p_client_id uuid default auth.uid(), p_location_id uuid default null)
returns jsonb language plpgsql stable security invoker set search_path = public as $$
declare v_status text; v_loc public.client_google_locations; v_snap public.client_google_reputation_snapshots;
  v_manual public.client_google_reviews_metrics; v_stats jsonb;
begin
  select status into v_status from public.client_google_connections where client_id = p_client_id;
  select * into v_loc from public.client_google_locations
  where client_id = p_client_id and is_selected and (id = p_location_id or (p_location_id is null and is_primary));
  if p_location_id is not null and v_loc.id is null then raise exception 'location_not_found'; end if;
  select * into v_snap from public.client_google_reputation_snapshots where location_id = v_loc.id order by snapshot_date desc limit 1;

  if v_status = 'connected' or v_snap.location_id is not null then
    select jsonb_build_object(
      'new_reviews_30d', count(*) filter (where review_created_at >= now() - interval '30 days'),
      'unanswered', count(*) filter (where not has_reply),
      'response_rate', round(100.0 * count(*) filter (where has_reply) / count(*)),
      'by_rating', jsonb_build_object('1', count(*) filter (where star_rating = 1), '2', count(*) filter (where star_rating = 2),
        '3', count(*) filter (where star_rating = 3), '4', count(*) filter (where star_rating = 4), '5', count(*) filter (where star_rating = 5)))
    into v_stats from public.client_google_reviews where location_id = v_loc.id having count(*) > 0;
    return jsonb_build_object('source', 'google', 'connection_status', v_status, 'location_id', v_loc.id,
      'average_rating', v_snap.average_rating, 'total_reviews', v_snap.total_reviews, 'as_of', v_snap.fetched_at,
      'last_sync_at', v_loc.last_sync_at) || coalesce(v_stats, '{}'::jsonb);
  end if;

  select * into v_manual from public.client_google_reviews_metrics where client_id = p_client_id order by report_month desc limit 1;
  if v_manual.id is not null then
    return jsonb_build_object('source', 'manual', 'connection_status', v_status, 'report_month', v_manual.report_month,
      'average_rating', v_manual.rating, 'total_reviews', v_manual.total_reviews, 'new_reviews_month', v_manual.new_reviews_month,
      'response_rate', v_manual.response_rate, 'as_of', v_manual.updated_at);
  end if;
  return jsonb_build_object('source', 'none', 'connection_status', v_status);
end $$;

-- Super Admin: one line per shop, with connection state and errors but no review, figure or token.
create or replace function public.admin_google_overview()
returns table (client_id uuid, business_name text, module_enabled boolean, connection_status text, share_with_stamup boolean,
  connected_at timestamptz, deactivated_at timestamptz, locations_total bigint, locations_selected bigint, last_sync_at timestamptz,
  last_error_code text, sync_errors_24h bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Forbidden'; end if;
  return query
  select b.id, b.business_name, public.client_has_feature(b.id, 'google_reviews'), coalesce(c.status, 'not_connected'),
    coalesce(c.share_with_stamup, false), c.connected_at, c.deactivated_at, coalesce(l.total, 0), coalesce(l.selected, 0), l.last_sync,
    coalesce(c.last_error_code, l.error_code), (select count(*) from public.client_google_sync_logs s
      where s.client_id = b.id and s.status = 'error' and s.started_at > now() - interval '24 hours')
  from public.butcher_profiles b
  left join public.client_google_connections c on c.client_id = b.id
  left join lateral (select count(*) total, count(*) filter (where x.is_selected) selected, max(x.last_sync_at) last_sync,
    max(x.last_error_code) filter (where x.is_selected) error_code from public.client_google_locations x where x.client_id = b.id) l on true
  order by b.business_name, b.id;
end $$;

-- ============================================================================
-- 5. SERVER ONLY (Edge Functions with the service role)
-- ============================================================================
-- Saves a connection and puts the refresh token in Vault. Another Google account replaces the old one and its data.
create or replace function public.google_server_save_connection(p_client_id uuid, p_account_id text, p_account_email text, p_scopes text[], p_refresh_token text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_con public.client_google_connections; v_secret uuid;
begin
  if not public.client_has_feature(p_client_id, 'google_reviews') then raise exception 'feature_not_enabled'; end if;
  if nullif(p_refresh_token, '') is null then raise exception 'refresh_token_required'; end if;
  select * into v_con from public.client_google_connections where client_id = p_client_id for update;
  if v_con.id is not null and v_con.google_account_id <> p_account_id then
    delete from public.client_google_connections where id = v_con.id; -- its data and secret follow; sharing starts again at "no"
    v_con := null;
  end if;
  insert into public.client_google_connections (client_id, google_account_id, google_account_email, scopes)
  values (p_client_id, p_account_id, p_account_email, coalesce(p_scopes, '{}'))
  on conflict (client_id) do update set google_account_email = excluded.google_account_email, scopes = excluded.scopes,
    status = 'connected', deactivated_at = null, last_error_code = null, connected_at = now(), updated_at = now()
  returning * into v_con;
  if v_con.token_secret_id is not null then
    perform vault.update_secret(v_con.token_secret_id, p_refresh_token);
  else
    v_secret := vault.create_secret(p_refresh_token, 'google_business_' || v_con.id::text, 'Google Business Profile refresh token');
    update public.client_google_connections set token_secret_id = v_secret where id = v_con.id;
  end if;
  return v_con.id;
end $$;

-- The token, to call Google or (p_for_revocation) to end the access after the module was switched off.
create or replace function public.google_server_refresh_token(p_client_id uuid, p_for_revocation boolean default false)
returns text language plpgsql stable security definer set search_path = public as $$
declare v_con public.client_google_connections;
begin
  select * into v_con from public.client_google_connections where client_id = p_client_id;
  if v_con.id is null then raise exception 'google_not_connected'; end if;
  if not p_for_revocation and (v_con.status <> 'connected' or not public.client_has_feature(p_client_id, 'google_reviews')) then
    raise exception 'google_access_not_active';
  end if;
  return (select decrypted_secret from vault.decrypted_secrets where id = v_con.token_secret_id);
end $$;

-- Deletes the connection, its Google data and its token at once. Call it after revoking the token at Google.
create or replace function public.google_server_disconnect(p_client_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  delete from public.client_google_connections where client_id = p_client_id;
  return found;
end $$;

create or replace function public._google_delete_secret()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.token_secret_id is not null then delete from vault.secrets where id = old.token_secret_id; end if;
  return null;
end $$;
drop trigger if exists google_delete_secret on public.client_google_connections;
create trigger google_delete_secret after delete on public.client_google_connections for each row execute function public._google_delete_secret();

-- The shop of a location that may receive data: module on, connected, business selected. The row stays locked until the end
-- of the write, so a business cannot be deselected halfway through.
create or replace function public._google_active_location(p_location_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_client uuid;
begin
  select l.client_id into v_client from public.client_google_locations l
  join public.client_google_connections c on c.id = l.connection_id
  where l.id = p_location_id and l.is_selected and c.status = 'connected' and public.client_has_feature(l.client_id, 'google_reviews')
  for share of l;
  if v_client is null then raise exception 'google_location_not_active'; end if;
  return v_client;
end $$;

-- Businesses of the connected account. Keeps the shop's choices; a single business is selected automatically.
create or replace function public.google_server_save_locations(p_client_id uuid, p_locations jsonb, p_complete boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare v_con public.client_google_connections; v_count integer; v_now timestamptz := clock_timestamp();
begin
  select * into v_con from public.client_google_connections where client_id = p_client_id and status = 'connected' for update;
  if v_con.id is null or not public.client_has_feature(p_client_id, 'google_reviews') then raise exception 'google_access_not_active'; end if;
  insert into public.client_google_locations (client_id, connection_id, google_account_name, google_location_name, title, address,
    is_service_area, service_area, phone, website_url, category, place_id, maps_url, review_url, is_verified, fetched_at)
  select distinct on (x.google_location_name) p_client_id, v_con.id, x.google_account_name, x.google_location_name, x.title, x.address,
    coalesce(x.is_service_area, false), x.service_area, x.phone, x.website_url, x.category, x.place_id, x.maps_url, x.review_url,
    coalesce(x.is_verified, false), v_now
  from jsonb_to_recordset(p_locations) x (google_account_name text, google_location_name text, title text, address text, is_service_area boolean,
    service_area text, phone text, website_url text, category text, place_id text, maps_url text, review_url text, is_verified boolean)
  order by x.google_location_name
  on conflict (client_id, google_location_name) do update set connection_id = excluded.connection_id, google_account_name = excluded.google_account_name,
    title = excluded.title, address = excluded.address, is_service_area = excluded.is_service_area, service_area = excluded.service_area,
    phone = excluded.phone, website_url = excluded.website_url, category = excluded.category, place_id = excluded.place_id,
    maps_url = excluded.maps_url, review_url = excluded.review_url, is_verified = excluded.is_verified, fetched_at = excluded.fetched_at;
  get diagnostics v_count = row_count;
  -- p_complete: this is the full list, so a business missing from it is no longer managed by this account.
  if p_complete then
    delete from public.client_google_locations where client_id = p_client_id and fetched_at < v_now;
    if (select count(*) from public.client_google_locations where client_id = p_client_id) = 1 then
      update public.client_google_locations set is_selected = true, is_primary = true where client_id = p_client_id;
    end if;
  end if;
  return v_count;
end $$;

-- p_fetched_at: when Google answered. An older answer arriving late never replaces a newer one.
create or replace function public.google_server_save_reviews(p_location_id uuid, p_reviews jsonb, p_fetched_at timestamptz default now())
returns integer language plpgsql security definer set search_path = public as $$
declare v_client uuid := public._google_active_location(p_location_id); v_count integer;
begin
  insert into public.client_google_reviews as r (client_id, location_id, google_review_id, reviewer_name, is_anonymous, star_rating, comment,
    review_created_at, review_updated_at, reply_comment, reply_updated_at, reply_status, fetched_at)
  select distinct on (x.google_review_id) v_client, p_location_id, x.google_review_id,
    case when coalesce(x.is_anonymous, false) then null else x.reviewer_name end, coalesce(x.is_anonymous, false), x.star_rating, nullif(x.comment, ''),
    x.review_created_at, coalesce(x.review_updated_at, x.review_created_at), nullif(x.reply_comment, ''), x.reply_updated_at, x.reply_status,
    least(p_fetched_at, now())
  from jsonb_to_recordset(p_reviews) x (google_review_id text, reviewer_name text, is_anonymous boolean, star_rating smallint, comment text,
    review_created_at timestamptz, review_updated_at timestamptz, reply_comment text, reply_updated_at timestamptz, reply_status text)
  order by x.google_review_id, x.review_updated_at desc nulls last
  on conflict (location_id, google_review_id) do update set reviewer_name = excluded.reviewer_name, is_anonymous = excluded.is_anonymous,
    star_rating = excluded.star_rating, comment = excluded.comment, review_created_at = excluded.review_created_at,
    review_updated_at = excluded.review_updated_at, reply_comment = excluded.reply_comment, reply_updated_at = excluded.reply_updated_at,
    reply_status = excluded.reply_status, fetched_at = excluded.fetched_at
  where r.fetched_at <= excluded.fetched_at;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- After ALL reviews were read again: removes the ones Google no longer returns.
create or replace function public.google_server_remove_missing_reviews(p_location_id uuid, p_full_sync_started_at timestamptz)
returns integer language plpgsql security definer set search_path = public as $$
declare v_count integer;
begin
  perform public._google_active_location(p_location_id);
  if p_full_sync_started_at is null or p_full_sync_started_at > now() then raise exception 'invalid_sync_start'; end if;
  delete from public.client_google_reviews where location_id = p_location_id and fetched_at < p_full_sync_started_at;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

create or replace function public.google_server_save_metrics(p_location_id uuid, p_metrics jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare v_client uuid := public._google_active_location(p_location_id); v_count integer;
begin
  -- Older days are shown live from Google and not stored.
  insert into public.client_google_metrics_daily (client_id, location_id, metric_date, metric, value, fetched_at)
  select distinct on (x.metric, x.metric_date) v_client, p_location_id, x.metric_date, x.metric, x.value, now()
  from jsonb_to_recordset(p_metrics) x (metric_date date, metric text, value bigint)
  where x.metric_date > current_date - 30 and x.value is not null
  order by x.metric, x.metric_date
  on conflict (location_id, metric, metric_date) do update set value = excluded.value, fetched_at = excluded.fetched_at;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

create or replace function public.google_server_save_reputation(p_location_id uuid, p_average_rating numeric, p_total_reviews integer)
returns void language plpgsql security definer set search_path = public as $$
declare v_client uuid := public._google_active_location(p_location_id);
begin
  insert into public.client_google_reputation_snapshots (client_id, location_id, snapshot_date, average_rating, total_reviews)
  values (v_client, p_location_id, (now() at time zone 'Europe/Paris')::date, case when p_total_reviews > 0 then p_average_rating end, p_total_reviews)
  on conflict (location_id, snapshot_date) do update set average_rating = excluded.average_rating, total_reviews = excluded.total_reviews, fetched_at = now();
end $$;

-- Closes a log line and updates the state shown in both dashboards.
create or replace function public.google_server_finish_sync(p_log_id bigint, p_items integer default 0, p_api_calls integer default 0, p_error_code text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_log public.client_google_sync_logs;
begin
  update public.client_google_sync_logs set status = case when p_error_code is null then 'success' else 'error' end, finished_at = now(),
    items_count = coalesce(p_items, 0), api_calls = coalesce(p_api_calls, 0), error_code = p_error_code
  where id = p_log_id and status = 'running' returning * into v_log;
  if v_log.id is null then raise exception 'sync_not_running'; end if;
  update public.client_google_locations set last_error_code = p_error_code,
    last_sync_at = case when p_error_code is null then now() else last_sync_at end where id = v_log.location_id;
  if p_error_code = 'invalid_grant' then -- Google refused the token: the shop must connect again
    update public.client_google_connections set status = 'reconnect_required', last_error_code = p_error_code, updated_at = now()
    where client_id = v_log.client_id and status = 'connected';
  end if;
end $$;

-- ============================================================================
-- 6. MODULE SWITCHED OFF, AND RETENTION
-- ============================================================================
-- Off: the policies hide everything at once. The data waits 7 days, so a switch clicked by mistake costs nothing.
create or replace function public._google_module_switched()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    update public.client_google_connections set deactivated_at = now(), updated_at = now() where client_id = old.client_id and deactivated_at is null;
    return null;
  end if;
  if not new.google_reviews then
    update public.client_google_connections set deactivated_at = now(), updated_at = now() where client_id = new.client_id and deactivated_at is null;
  else
    update public.client_google_connections set deactivated_at = null, updated_at = now()
    where client_id = new.client_id and deactivated_at is not null and status <> 'revoke_pending';
  end if;
  return null;
end $$;
drop trigger if exists google_module_switched on public.client_feature_access;
create trigger google_module_switched after insert or delete or update of google_reviews on public.client_feature_access
for each row execute function public._google_module_switched();

create or replace function public._google_purge_expired()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_limit timestamptz := now() - interval '29 days'; -- runs once a day: nothing reaches 30 days
  v_reviews integer; v_metrics integer; v_snapshots integer; v_revoked integer;
begin
  delete from public.client_google_reviews where fetched_at < v_limit; get diagnostics v_reviews = row_count;
  delete from public.client_google_metrics_daily where fetched_at < v_limit or metric_date <= current_date - 30; get diagnostics v_metrics = row_count;
  delete from public.client_google_reputation_snapshots where fetched_at < v_limit; get diagnostics v_snapshots = row_count;
  -- Business details expire too; the identifiers stay so the shop keeps its choice of businesses.
  update public.client_google_locations set title = null, address = null, service_area = null, phone = null, website_url = null,
    category = null, maps_url = null, review_url = null
  where fetched_at < v_limit and coalesce(title, address, service_area, phone, website_url, category, maps_url, review_url) is not null;
  -- Switched off for 7 days: the data goes now, the token once the server has revoked it at Google, 14 days at the latest.
  update public.client_google_connections set status = 'revoke_pending', updated_at = now()
  where deactivated_at < now() - interval '7 days' and status <> 'revoke_pending';
  get diagnostics v_revoked = row_count;
  delete from public.client_google_locations l using public.client_google_connections c where c.id = l.connection_id and c.status = 'revoke_pending';
  delete from public.client_google_connections where status = 'revoke_pending' and deactivated_at < now() - interval '14 days';
  delete from public.client_google_sync_logs where started_at < now() - interval '90 days';
  return jsonb_build_object('reviews', v_reviews, 'metrics', v_metrics, 'snapshots', v_snapshots, 'revoke_pending', v_revoked);
end $$;
select cron.unschedule('google-business-retention') where exists (select 1 from cron.job where jobname = 'google-business-retention');
select cron.schedule('google-business-retention', '40 2 * * *', 'select public._google_purge_expired()');

-- ============================================================================
-- 7. WHO CAN CALL WHAT
-- ============================================================================
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'google\_server\_%'
    or p.proname in ('_google_require_client','_google_active_location','_google_delete_secret','_google_module_switched','_google_purge_expired')) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    if f::text like '%google\_server\_%' then execute format('grant execute on function %s to service_role', f); end if;
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('save_my_google_locations',
    'save_my_google_sharing','client_request_google_module','google_reviews_page','google_reputation_summary','admin_google_overview') loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
