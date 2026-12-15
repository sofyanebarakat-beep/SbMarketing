-- Stamup · Google Business Profile, step 8: reading the reviews, rating and statistics of the main business.
-- The tables, the saving functions and the 30-day limit already exist since step 2. Safe to run more than once.
-- Undo: supabase/rollback/20261222090000_google_data_sync.down.sql (before the one of step 7).

-- Opens one log line for the reviews and one for the statistics. Empty: no business chosen, access not active, or asked too
-- soon (15 minutes after a success, 1 minute after anything else). A business just chosen is read at once.
create or replace function public.google_server_data_begin(p_client_id uuid, p_source text default 'manual')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_loc public.client_google_locations; v_reviews bigint; v_metrics bigint;
begin
  perform 1 from public.client_google_connections where client_id = p_client_id and status = 'connected' for update;
  if not found or not public.client_has_feature(p_client_id, 'google_reviews') then return null; end if;
  select * into v_loc from public.client_google_locations where client_id = p_client_id and is_primary;
  if v_loc.id is null then return null; end if;
  if p_source = 'manual' and exists (select 1 from public.client_google_sync_logs where location_id = v_loc.id and job = 'reviews_full'
    and started_at > now() - case when status = 'success' then interval '15 minutes' else interval '1 minute' end) then
    return null;
  end if;
  insert into public.client_google_sync_logs (client_id, location_id, job, trigger_source) values (p_client_id, v_loc.id, 'reviews_full', p_source) returning id into v_reviews;
  insert into public.client_google_sync_logs (client_id, location_id, job, trigger_source) values (p_client_id, v_loc.id, 'metrics', p_source) returning id into v_metrics;
  return jsonb_build_object('location_id', v_loc.id, 'account', v_loc.google_account_name, 'location', v_loc.google_location_name,
    'reviews_log', v_reviews, 'metrics_log', v_metrics, 'started_at', now());
end $$;

-- Last success and last error of one job, for the main business only.
create or replace function public._google_job_state(p_client_id uuid, p_job text)
returns jsonb language sql stable security definer set search_path = public as $$
  with logs as (
    select g.* from public.client_google_sync_logs g join public.client_google_locations l on l.id = g.location_id
    where l.client_id = p_client_id and l.is_primary and g.job = p_job and g.status <> 'running')
  select jsonb_build_object('synced_at', (select max(finished_at) from logs where status = 'success'), 'error', (select error_code from logs order by id desc limit 1))
$$;

create or replace function public.google_server_locations_state(p_client_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with logs as (
    select l.* from public.client_google_sync_logs l join public.client_google_connections c on c.client_id = l.client_id
    where l.client_id = p_client_id and l.job = 'locations' and l.status <> 'running' and l.started_at >= c.connected_at)
  select jsonb_build_object(
    'synced_at', (select max(finished_at) from logs where status = 'success'),
    'sync_error', (select error_code from logs order by id desc limit 1),
    'reviews', public._google_job_state(p_client_id, 'reviews_full'), 'metrics', public._google_job_state(p_client_id, 'metrics'),
    'locations', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'address', coalesce(address, service_area),
      'is_verified', is_verified, 'is_selected', is_selected, 'is_primary', is_primary) order by title, id)
      from public.client_google_locations where client_id = p_client_id), '[]'::jsonb))
$$;

-- Once a day for each shop, and within the hour for a business that was never read.
create or replace function public.google_server_connections_to_check(p_limit integer default 50)
returns table (client_id uuid, status text) language sql stable security definer set search_path = public as $$
  select c.client_id, c.status from public.client_google_connections c
  where c.status = 'revoke_pending' or (c.status = 'connected' and public.client_has_feature(c.client_id, 'google_reviews') and (
    coalesce(c.last_checked_at, c.connected_at) < now() - interval '1 day'
    -- Opening the page also checks the token, so the age of the data is looked at separately.
    or (c.connected_at < now() - interval '1 day' and not exists (select 1 from public.client_google_sync_logs l
      where l.client_id = c.client_id and l.job = 'locations' and l.started_at > now() - interval '1 day'))
    or exists (select 1 from public.client_google_locations p where p.client_id = c.client_id and p.is_primary
      and not exists (select 1 from public.client_google_sync_logs l where l.location_id = p.id and l.job = 'reviews_full'))))
  order by coalesce(c.last_checked_at, c.connected_at) limit least(greatest(p_limit, 1), 100)
$$;

revoke all on function public._google_job_state(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.google_server_data_begin(uuid, text) from public, anon, authenticated;
grant execute on function public.google_server_data_begin(uuid, text) to service_role;

notify pgrst, 'reload schema';
