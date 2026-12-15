-- Undoes 20261216090000_google_business_profile.sql. Kept outside migrations/ so it never runs by itself.
-- It deletes the Google connections, synchronized data and tokens. Manual figures, review links, QR codes and
-- permissions are not touched. Once real shops are connected, revoke their tokens at Google first.
select cron.unschedule('google-business-retention') where exists (select 1 from cron.job where jobname = 'google-business-retention');
drop trigger if exists google_module_switched on public.client_feature_access;
delete from public.client_google_connections; -- its trigger removes the tokens from Vault
drop table if exists public.client_google_sync_logs, public.client_google_reputation_snapshots, public.client_google_metrics_daily,
  public.client_google_reviews, public.client_google_locations, public.client_google_connections;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'google\_server\_%' or p.proname in (
    '_google_require_client','_google_active_location','_google_delete_secret','_google_module_switched','_google_purge_expired','_google_shared_clients',
    'save_my_google_locations','save_my_google_sharing','client_request_google_module','google_reviews_page','google_reputation_summary','admin_google_overview')) loop
    execute format('drop function %s', f);
  end loop;
end $$;
notify pgrst, 'reload schema';
