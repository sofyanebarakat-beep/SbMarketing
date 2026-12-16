-- The e-mail and notification job waited only 5 seconds (pg_net's default), less than a cold start of the function can take.
do $$
declare j record;
begin
  -- The test database has no real pg_cron.
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'cron' and p.proname = 'alter_job') then return; end if;
  for j in execute $q$select jobid, command from cron.job where jobname = 'process-loyalty-email-events' and command ilike '%net.http_post(%' and command not ilike '%timeout_milliseconds%'$q$ loop
    execute 'select cron.alter_job($1, command := $2)' using j.jobid, regexp_replace(j.command, 'net\.http_post\(', 'net.http_post(timeout_milliseconds:=60000,');
  end loop;
end $$;
