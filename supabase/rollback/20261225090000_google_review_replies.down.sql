-- Undoes 20261225090000_google_review_replies.sql. Put the previous functions back first. The shops' reply texts are lost.
drop function if exists public.google_server_notify_reviews(uuid, text, text);
drop function if exists public.google_server_auto_reply_saved(uuid, text);
drop function if exists public.google_server_auto_reply_allowed(uuid);
drop function if exists public.google_server_take_new_reviews(uuid);
drop function if exists public.google_server_reviews_begin(uuid);
drop function if exists public.google_server_reviews_due(integer);
drop function if exists public.google_reviews_by_month(uuid);
drop function if exists public.save_my_google_review_settings(boolean, boolean, integer, text[]);
drop table if exists public.client_google_review_settings;
alter table public.client_google_reviews drop column if exists auto_reply_at, drop column if exists seen_at;
alter table public.client_google_locations drop column if exists reviews_since;
notify pgrst, 'reload schema';
