-- Stamup · Google Business Profile, step 4: reading the businesses of a connected Google account and showing the result.
-- Adds functions only: no table, column or existing function changes. Safe to run more than once.
-- Undo: supabase/rollback/20261218090000_google_locations.down.sql (before the one of step 3).

-- Opens a synchronization. Empty when the shop asked too soon: 1 minute after any attempt, 15 minutes after a success.
-- connected_at identifies the authorization: the answer is refused if the shop connects another account in the meantime.
create or replace function public.google_server_locations_begin(p_client_id uuid, p_source text default 'manual')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_con public.client_google_connections; v_log bigint;
begin
  select * into v_con from public.client_google_connections where client_id = p_client_id for update;
  if v_con.id is null then raise exception 'google_not_connected'; end if;
  if v_con.status <> 'connected' or not public.client_has_feature(p_client_id, 'google_reviews') then raise exception 'google_access_not_active'; end if;
  if p_source = 'manual' and exists (select 1 from public.client_google_sync_logs where client_id = p_client_id and job = 'locations'
    and started_at >= v_con.connected_at and started_at > now() - case when status = 'success' then interval '15 minutes' else interval '1 minute' end) then
    return null;
  end if;
  insert into public.client_google_sync_logs (client_id, job, trigger_source) values (p_client_id, 'locations', p_source) returning id into v_log;
  return jsonb_build_object('log_id', v_log, 'connected_at', v_con.connected_at);
end $$;

-- Saves what Google answered and closes the log line, together or not at all.
create or replace function public.google_server_locations_save(p_client_id uuid, p_connected_at timestamptz, p_log_id bigint, p_locations jsonb, p_complete boolean, p_api_calls integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.client_google_connections where client_id = p_client_id and connected_at = p_connected_at for update;
  if not found or not exists (select 1 from public.client_google_sync_logs where id = p_log_id and client_id = p_client_id) then
    raise exception 'google_connection_changed';
  end if;
  perform public.google_server_save_locations(p_client_id, p_locations, p_complete);
  perform public.google_server_finish_sync(p_log_id, jsonb_array_length(p_locations), p_api_calls);
end $$;

-- What both dashboards show. Only the attempts made with the current authorization count.
create or replace function public.google_server_locations_state(p_client_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with logs as (
    select l.* from public.client_google_sync_logs l join public.client_google_connections c on c.client_id = l.client_id
    where l.client_id = p_client_id and l.job = 'locations' and l.status <> 'running' and l.started_at >= c.connected_at)
  select jsonb_build_object(
    'synced_at', (select max(finished_at) from logs where status = 'success'),
    'sync_error', (select error_code from logs order by id desc limit 1),
    'locations', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'address', coalesce(address, service_area),
      'is_verified', is_verified, 'is_selected', is_selected, 'is_primary', is_primary) order by title, id)
      from public.client_google_locations where client_id = p_client_id), '[]'::jsonb))
$$;

-- Super Admin: the same state for every connected shop. No review, figure or token.
create or replace function public.admin_google_locations()
returns table (client_id uuid, state jsonb) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Forbidden'; end if;
  return query select c.client_id, public.google_server_locations_state(c.client_id) from public.client_google_connections c;
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('google_server_locations_begin','google_server_locations_save','google_server_locations_state') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
revoke all on function public.admin_google_locations() from public, anon;
grant execute on function public.admin_google_locations() to authenticated;

notify pgrst, 'reload schema';
