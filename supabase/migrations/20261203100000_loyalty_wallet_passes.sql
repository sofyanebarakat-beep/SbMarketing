create table if not exists public.loyalty_wallet_passes (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.loyalty_memberships(id) on delete cascade,
  provider text not null check (provider in ('apple','google')),
  external_id text not null,
  status text not null default 'active' check (status in ('active','removed','suspended')),
  last_synced_at timestamptz,
  sync_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(membership_id,provider)
);
alter table public.loyalty_wallet_passes enable row level security;
grant select on public.loyalty_wallet_passes to authenticated;
drop policy if exists "Owners read loyalty wallet passes" on public.loyalty_wallet_passes;
create policy "Owners read loyalty wallet passes" on public.loyalty_wallet_passes for select to authenticated
using(exists(select 1 from public.loyalty_memberships m where m.id=membership_id and (m.establishment_id=auth.uid() or public.is_platform_admin())));

do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname='sync-loyalty-wallet-passes';
  perform cron.schedule('sync-loyalty-wallet-passes','*/10 * * * *',
    $job$select net.http_post(url:='https://juoyoqcmpqkcwsdtanhv.supabase.co/functions/v1/butcher-wallet',headers:='{"Content-Type":"application/json"}'::jsonb,body:='{"action":"sync"}'::jsonb);$job$);
exception when others then raise notice 'Wallet sync cron could not be scheduled: %',sqlerrm; end $$;

notify pgrst,'reload schema';
