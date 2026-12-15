-- Undoes 20261222090000_google_data_sync.sql. Run it before the rollback of step 7, after putting the previous functions back.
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

create or replace function public.google_server_connections_to_check(p_limit integer default 50)
returns table (client_id uuid, status text) language sql stable security definer set search_path = public as $$
  select c.client_id, c.status from public.client_google_connections c
  where c.status = 'revoke_pending' or (c.status = 'connected' and public.client_has_feature(c.client_id, 'google_reviews')
    and coalesce(c.last_checked_at, c.connected_at) < now() - interval '1 day')
  order by coalesce(c.last_checked_at, c.connected_at) limit least(greatest(p_limit, 1), 100)
$$;

drop function if exists public._google_job_state(uuid, text);
drop function if exists public.google_server_data_begin(uuid, text);
notify pgrst, 'reload schema';
