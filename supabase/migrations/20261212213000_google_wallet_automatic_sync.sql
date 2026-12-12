-- Durable Google Wallet synchronization, merchant controls and notification throttling.

create table if not exists public.loyalty_wallet_settings (
  establishment_id uuid primary key references public.butcher_profiles(id) on delete cascade,
  enabled boolean not null default true,
  notify_points boolean not null default true,
  notify_rewards boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.loyalty_wallet_passes (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.loyalty_memberships(id) on delete cascade,
  provider text not null default 'google' check (provider = 'google'),
  external_id text not null,
  status text not null default 'active' check (status in ('active','suspended','removed','error')),
  last_points integer,
  last_synced_at timestamptz,
  last_error text,
  notification_times timestamptz[] not null default '{}'::timestamptz[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (membership_id, provider),
  unique (external_id)
);

create table if not exists public.loyalty_wallet_sync_queue (
  membership_id uuid primary key references public.loyalty_memberships(id) on delete cascade,
  reason text not null default 'data_changed',
  notify boolean not null default false,
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists loyalty_wallet_queue_due_idx on public.loyalty_wallet_sync_queue(available_at) where locked_at is null;

alter table public.loyalty_wallet_settings enable row level security;
alter table public.loyalty_wallet_passes enable row level security;
alter table public.loyalty_wallet_sync_queue enable row level security;
grant select on public.loyalty_wallet_settings, public.loyalty_wallet_passes to authenticated;

drop policy if exists "Merchants read wallet settings" on public.loyalty_wallet_settings;
create policy "Merchants read wallet settings" on public.loyalty_wallet_settings for select to authenticated
using (establishment_id = auth.uid() or public.is_platform_admin());
drop policy if exists "Merchants read wallet passes" on public.loyalty_wallet_passes;
create policy "Merchants read wallet passes" on public.loyalty_wallet_passes for select to authenticated
using (exists(select 1 from public.loyalty_memberships m where m.id=membership_id and (m.establishment_id=auth.uid() or public.is_platform_admin())));

create or replace function public._loyalty_wallet_enqueue(p_membership_id uuid, p_reason text, p_notify boolean default false)
returns void language plpgsql security definer set search_path=public as $$
begin
  if exists(select 1 from public.loyalty_wallet_passes where membership_id=p_membership_id and provider='google' and status <> 'removed') then
    insert into public.loyalty_wallet_sync_queue(membership_id,reason,notify)
    values(p_membership_id,left(coalesce(p_reason,'data_changed'),60),coalesce(p_notify,false))
    on conflict(membership_id) do update set
      reason=excluded.reason, notify=loyalty_wallet_sync_queue.notify or excluded.notify,
      attempts=0, available_at=now(), locked_at=null, last_error=null, updated_at=now();
  end if;
end $$;

create or replace function public._loyalty_wallet_member_changed()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='UPDATE' and (old.points_balance,old.first_name,old.last_name,old.status)
    is distinct from (new.points_balance,new.first_name,new.last_name,new.status) then
    perform public._loyalty_wallet_enqueue(new.id,
      case when old.points_balance is distinct from new.points_balance then 'points_changed' else 'customer_changed' end,
      old.points_balance is distinct from new.points_balance);
  end if;
  return new;
end $$;
drop trigger if exists loyalty_wallet_member_changed on public.loyalty_memberships;
create trigger loyalty_wallet_member_changed after update on public.loyalty_memberships
for each row execute function public._loyalty_wallet_member_changed();

create or replace function public._loyalty_wallet_reward_changed()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='DELETE' then
    perform public._loyalty_wallet_enqueue(old.membership_id,'reward_changed',true); return old;
  end if;
  perform public._loyalty_wallet_enqueue(new.membership_id,'reward_changed',true);
  return new;
end $$;
drop trigger if exists loyalty_wallet_reward_changed on public.loyalty_rewards;
create trigger loyalty_wallet_reward_changed after insert or update or delete on public.loyalty_rewards
for each row execute function public._loyalty_wallet_reward_changed();

create or replace function public._loyalty_wallet_enqueue_shop(p_establishment_id uuid, p_reason text)
returns void language plpgsql security definer set search_path=public as $$
begin
  insert into public.loyalty_wallet_sync_queue(membership_id,reason,notify)
  select w.membership_id,left(p_reason,60),false from public.loyalty_wallet_passes w
  join public.loyalty_memberships m on m.id=w.membership_id
  where m.establishment_id=p_establishment_id and w.provider='google' and w.status <> 'removed'
  on conflict(membership_id) do update set reason=excluded.reason,attempts=0,available_at=now(),locked_at=null,last_error=null,updated_at=now();
end $$;

create or replace function public._loyalty_wallet_program_changed()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  perform public._loyalty_wallet_enqueue_shop(new.establishment_id,'merchant_brand_changed'); return new;
end $$;
drop trigger if exists loyalty_wallet_program_changed on public.loyalty_programs;
create trigger loyalty_wallet_program_changed after update of name,primary_color,card_design,status on public.loyalty_programs
for each row execute function public._loyalty_wallet_program_changed();

create or replace function public._loyalty_wallet_version_changed()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_establishment uuid;
begin
  select establishment_id into v_establishment from public.loyalty_programs where id=new.program_id;
  perform public._loyalty_wallet_enqueue_shop(v_establishment,'reward_program_changed'); return new;
end $$;
drop trigger if exists loyalty_wallet_version_changed on public.loyalty_program_versions;
create trigger loyalty_wallet_version_changed after insert or update on public.loyalty_program_versions
for each row execute function public._loyalty_wallet_version_changed();

create or replace function public._loyalty_wallet_profile_changed()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if (old.business_name,old.logo_url,old.image_url) is distinct from (new.business_name,new.logo_url,new.image_url) then
    perform public._loyalty_wallet_enqueue_shop(new.id,'merchant_brand_changed');
  end if; return new;
end $$;
drop trigger if exists loyalty_wallet_profile_changed on public.butcher_profiles;
create trigger loyalty_wallet_profile_changed after update on public.butcher_profiles
for each row execute function public._loyalty_wallet_profile_changed();

create or replace function public._loyalty_wallet_claim(p_limit integer default 25)
returns setof public.loyalty_wallet_sync_queue language plpgsql security definer set search_path=public as $$
begin
  return query update public.loyalty_wallet_sync_queue q set locked_at=now(),attempts=q.attempts+1,updated_at=now()
  where q.membership_id in (select x.membership_id from public.loyalty_wallet_sync_queue x
    where x.available_at<=now() and (x.locked_at is null or x.locked_at<now()-interval '10 minutes')
    order by x.available_at limit least(greatest(p_limit,1),100) for update skip locked)
  returning q.*;
end $$;

create or replace function public.save_my_wallet_settings(p_enabled boolean,p_notify_points boolean,p_notify_rewards boolean)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();
begin
  if v_user is null or not exists(select 1 from public.butcher_profiles where id=v_user) then raise exception 'merchant_auth_required' using errcode='42501'; end if;
  insert into public.loyalty_wallet_settings(establishment_id,enabled,notify_points,notify_rewards)
  values(v_user,coalesce(p_enabled,true),coalesce(p_notify_points,true),coalesce(p_notify_rewards,true))
  on conflict(establishment_id) do update set enabled=excluded.enabled,notify_points=excluded.notify_points,notify_rewards=excluded.notify_rewards,updated_at=now();
  if p_enabled then perform public._loyalty_wallet_enqueue_shop(v_user,'settings_enabled'); end if;
  return public.get_my_wallet_dashboard();
end $$;

create or replace function public.get_my_wallet_dashboard()
returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object(
    'enabled',coalesce(s.enabled,true),'notify_points',coalesce(s.notify_points,true),'notify_rewards',coalesce(s.notify_rewards,true),
    'saved_count',(select count(*) from public.loyalty_wallet_passes w join public.loyalty_memberships m on m.id=w.membership_id where m.establishment_id=auth.uid() and w.status='active'),
    'error_count',(select count(*) from public.loyalty_wallet_passes w join public.loyalty_memberships m on m.id=w.membership_id where m.establishment_id=auth.uid() and w.status='error'),
    'pending_count',(select count(*) from public.loyalty_wallet_sync_queue q join public.loyalty_memberships m on m.id=q.membership_id where m.establishment_id=auth.uid()),
    'last_synced_at',(select max(w.last_synced_at) from public.loyalty_wallet_passes w join public.loyalty_memberships m on m.id=w.membership_id where m.establishment_id=auth.uid()),
    'logo_url',coalesce(b.logo_url,b.image_url),'primary_color',p.primary_color,'business_name',b.business_name,'program_name',p.name)
  from public.butcher_profiles b
  left join public.loyalty_wallet_settings s on s.establishment_id=b.id
  left join public.loyalty_programs p on p.establishment_id=b.id
  where b.id=auth.uid()
$$;

revoke all on function public._loyalty_wallet_enqueue(uuid,text,boolean),public._loyalty_wallet_enqueue_shop(uuid,text),public._loyalty_wallet_claim(integer) from public,anon,authenticated;
revoke all on function public.save_my_wallet_settings(boolean,boolean,boolean),public.get_my_wallet_dashboard() from public,anon;
grant execute on function public.save_my_wallet_settings(boolean,boolean,boolean),public.get_my_wallet_dashboard() to authenticated;

-- Calls the worker only when work is waiting. The secret lives in Supabase Vault.
select cron.unschedule('loyalty-wallet-every-minute') where exists(select 1 from cron.job where jobname='loyalty-wallet-every-minute');
select cron.schedule('loyalty-wallet-every-minute','* * * * *',$job$
  select net.http_post(
    url:='https://juoyoqcmpqkcwsdtanhv.supabase.co/functions/v1/loyalty-wallet',
    headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',(select decrypted_secret from vault.decrypted_secrets where name='loyalty_wallet_cron_secret')),
    body:='{"action":"process"}'::jsonb,timeout_milliseconds:=30000)
  where exists(select 1 from public.loyalty_wallet_sync_queue where available_at<=now());
$job$);

notify pgrst,'reload schema';
