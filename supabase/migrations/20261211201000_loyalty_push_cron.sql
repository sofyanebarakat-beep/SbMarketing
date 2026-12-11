-- Sends due loyalty push campaigns every minute through the loyalty-push Edge Function.
-- The header secret is kept in Vault as 'loyalty_push_cron_secret' (same value as the function secret LOYALTY_PUSH_CRON_SECRET);
-- create it once with: select vault.create_secret('<secret>', 'loyalty_push_cron_secret');
select cron.unschedule('loyalty-push-every-minute') where exists (select 1 from cron.job where jobname = 'loyalty-push-every-minute');
select cron.schedule('loyalty-push-every-minute', '* * * * *', $job$
  update public.loyalty_push_campaigns set status = 'failed', error = 'timeout' where status = 'sending' and send_at < now() - interval '15 minutes';
  select net.http_post(
    url := 'https://juoyoqcmpqkcwsdtanhv.supabase.co/functions/v1/loyalty-push',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select decrypted_secret from vault.decrypted_secrets where name='loyalty_push_cron_secret')),
    body := '{"action":"process"}'::jsonb, timeout_milliseconds := 30000)
  where exists (select 1 from public.loyalty_push_campaigns where status = 'scheduled' and send_at <= now());
$job$);
