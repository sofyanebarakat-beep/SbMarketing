-- Back to pg_net's default of 5 seconds.
select cron.alter_job(jobid, command := replace(command, 'timeout_milliseconds:=60000,', '')) from cron.job where jobname = 'process-loyalty-email-events';
