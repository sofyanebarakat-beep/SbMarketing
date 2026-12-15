-- Undoes 20261217090000_google_oauth.sql. Run it before the rollback of step 2. Existing connections and tokens stay.
select cron.unschedule('google-token-check') where exists (select 1 from cron.job where jobname = 'google-token-check');
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('google_server_authorize',
    'google_server_oauth_begin','google_server_oauth_consume','google_server_connection','google_server_account_shared','google_server_token_checked',
    'google_server_connections_to_check','google_server_log') loop
    execute format('drop function %s', f);
  end loop;
end $$;
drop table if exists public.client_google_oauth_states;
alter table if exists public.client_google_connections drop column if exists last_checked_at;
notify pgrst, 'reload schema';
