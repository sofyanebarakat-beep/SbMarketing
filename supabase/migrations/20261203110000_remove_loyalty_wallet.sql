do $$
declare
  wallet_job_id bigint;
begin
  for wallet_job_id in
    select jobid from cron.job where jobname = 'sync-loyalty-wallet-passes'
  loop
    perform cron.unschedule(wallet_job_id);
  end loop;
exception
  when others then
    raise notice 'Wallet sync cron could not be removed: %', sqlerrm;
end $$;

drop table if exists public.loyalty_wallet_passes;

notify pgrst, 'reload schema';
