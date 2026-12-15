-- Undoes 20261220090000_google_admin_connect.sql. Run it before the rollback of step 5, after putting the previous functions back.
-- Without this migration a shop would see every business of Stamup's Google account: disconnect those shops first.
do $$
begin
  if exists (select 1 from public.client_google_connections where connected_by_stamup) then
    raise exception 'Disconnect the shops connected by Stamup first (Super Admin, Connexions Google)';
  end if;
end $$;

drop function if exists public.admin_save_google_location(uuid, uuid);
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

drop function if exists public._google_choose_locations(uuid, uuid, uuid[], uuid);
create or replace function public.admin_google_locations()
returns table (client_id uuid, state jsonb) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Forbidden'; end if;
  return query select c.client_id, public.google_server_locations_state(c.client_id) from public.client_google_connections c;
end $$;

do $$
begin
  drop policy if exists "google_client_select" on public.client_google_locations;
  create policy "google_client_select" on public.client_google_locations for select to authenticated using (
    client_id = (select auth.uid()) and (select public.client_has_feature((select auth.uid()), 'google_reviews')));
end $$;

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

drop function if exists public.google_server_save_connection(uuid, text, text, text[], text, boolean);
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

create or replace function public.google_server_connection(p_client_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('account_id', google_account_id, 'account_email', google_account_email, 'status', status,
    'connected_at', connected_at, 'last_error_code', last_error_code, 'last_checked_at', last_checked_at)
  from public.client_google_connections where client_id = p_client_id
$$;

drop function if exists public.google_server_oauth_client(uuid, text);
drop function if exists public.google_server_oauth_begin(uuid, text, text, uuid);
create or replace function public.google_server_oauth_begin(p_client_id uuid, p_state_hash text, p_code_verifier text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.google_server_authorize(p_client_id);
  delete from public.client_google_oauth_states where expires_at < now();
  insert into public.client_google_oauth_states (client_id, state_hash, code_verifier) values (p_client_id, p_state_hash, p_code_verifier)
  on conflict (client_id) do update set state_hash = excluded.state_hash, code_verifier = excluded.code_verifier, expires_at = excluded.expires_at;
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('google_server_oauth_begin','google_server_save_connection') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
alter table public.client_google_oauth_states drop column if exists started_by;
alter table public.client_google_connections drop column if exists connected_by_stamup;
grant select (google_account_email) on public.client_google_connections to authenticated;
notify pgrst, 'reload schema';
