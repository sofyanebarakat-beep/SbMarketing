-- Undoes 20261218090000_google_locations.sql. Run it before the rollback of step 3. Connections, businesses and logs stay.
drop function if exists public.admin_google_locations();
drop function if exists public.google_server_locations_state(uuid);
drop function if exists public.google_server_locations_save(uuid, timestamptz, bigint, jsonb, boolean, integer);
drop function if exists public.google_server_locations_begin(uuid, text);
notify pgrst, 'reload schema';
