-- Stamup · Google Business Profile, step 10: the statistics chart. Google's rules allow 30 days of storage, so older days are
-- read live when the shop opens the page and are never saved. This only tells the server which business to ask Google about.
-- Undo: supabase/rollback/20261224090000_google_statistics.down.sql (before the one of step 9).
create or replace function public.google_server_main_location(p_client_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select google_location_name from public.client_google_locations where client_id = p_client_id and is_primary
$$;
revoke all on function public.google_server_main_location(uuid) from public, anon, authenticated;
grant execute on function public.google_server_main_location(uuid) to service_role;
notify pgrst, 'reload schema';
