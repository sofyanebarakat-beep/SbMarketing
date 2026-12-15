-- Undoes 20261224090000_google_statistics.sql. Remove the function google-statistics first.
drop function if exists public.google_server_main_location(uuid);
notify pgrst, 'reload schema';
