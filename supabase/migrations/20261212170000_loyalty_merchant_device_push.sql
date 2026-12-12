-- Native mobile push alerts (FCM / APNs) for Stamup Business merchants.
-- Notifies the shop owner on their phone lock screen when a customer scans a visit awaiting
-- approval or unlocks a reward. Safe to run more than once.

create table if not exists public.loyalty_merchant_devices (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.butcher_profiles(id) on delete cascade,
  platform text not null check (platform in ('android','ios')),
  device_token text not null check (char_length(device_token) between 20 and 4096),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (establishment_id, device_token)
);
alter table public.loyalty_merchant_devices enable row level security;
drop policy if exists "Owners manage own merchant devices" on public.loyalty_merchant_devices;
create policy "Owners manage own merchant devices" on public.loyalty_merchant_devices
  for all to authenticated
  using (establishment_id = (select auth.uid()))
  with check (establishment_id = (select auth.uid()));
grant select, insert, update, delete on public.loyalty_merchant_devices to authenticated;

create table if not exists public.loyalty_merchant_push_queue (
  id bigint generated always as identity primary key,
  establishment_id uuid not null references public.butcher_profiles(id) on delete cascade,
  event_type text not null check (event_type in ('visit_pending','reward_unlocked')),
  title text not null,
  body text not null,
  route text not null default '#overview',
  status text not null default 'pending' check (status in ('pending','processing','sent','failed')),
  attempts integer not null default 0,
  error_message text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists loyalty_merchant_push_queue_pending_idx
  on public.loyalty_merchant_push_queue (status, created_at) where status in ('pending','failed');
alter table public.loyalty_merchant_push_queue enable row level security;
revoke all on public.loyalty_merchant_push_queue from anon, authenticated;

-- Merchant registers/refreshes their Android or iOS push token on app sign-in.
create or replace function public.register_my_merchant_device(p_platform text, p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_platform text := lower(trim(coalesce(p_platform,''))); v_token text := trim(coalesce(p_token,''));
begin
  if v_user is null then raise exception 'merchant_auth_required'; end if;
  if v_platform not in ('android','ios') then raise exception 'invalid_platform'; end if;
  if char_length(v_token) < 20 or char_length(v_token) > 4096 then raise exception 'invalid_token'; end if;
  insert into public.loyalty_merchant_devices (establishment_id, platform, device_token, enabled, updated_at)
  values (v_user, v_platform, v_token, true, now())
  on conflict (establishment_id, device_token) do update
    set platform = excluded.platform, enabled = true, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.register_my_merchant_device(text, text) from public, anon;
grant execute on function public.register_my_merchant_device(text, text) to authenticated;

create or replace function public.unregister_my_merchant_device(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'merchant_auth_required'; end if;
  delete from public.loyalty_merchant_devices
   where establishment_id = v_user and device_token = trim(coalesce(p_token,''));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.unregister_my_merchant_device(text) from public, anon;
grant execute on function public.unregister_my_merchant_device(text) to authenticated;

-- Queue a merchant push alert when a customer records a visit awaiting merchant approval.
create or replace function public._queue_merchant_visit_push()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if new.is_test or new.status <> 'pending' then return new; end if;
  if not exists (
    select 1 from public.loyalty_merchant_devices d
    where d.establishment_id = new.establishment_id and d.enabled
  ) then
    return new;
  end if;
  select coalesce(nullif(trim(concat_ws(' ', m.first_name, m.last_name)), ''), 'Un client')
    into v_name from public.loyalty_memberships m where m.id = new.membership_id;
  insert into public.loyalty_merchant_push_queue (establishment_id, event_type, title, body, route)
  values (
    new.establishment_id,
    'visit_pending',
    'Visite à valider · Stamup',
    v_name || ' vient de scanner votre QR code.',
    '#visits'
  );
  return new;
end $$;
drop trigger if exists queue_merchant_visit_push on public.loyalty_visits;
create trigger queue_merchant_visit_push after insert on public.loyalty_visits
for each row execute function public._queue_merchant_visit_push();
revoke all on function public._queue_merchant_visit_push() from public, anon, authenticated;

-- Queue a merchant push alert when a customer unlocks a reward.
create or replace function public._queue_merchant_reward_push()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_member public.loyalty_memberships; v_name text; v_reward text;
begin
  if new.is_test or new.status <> 'available' then return new; end if;
  select * into v_member from public.loyalty_memberships where id = new.membership_id;
  if v_member.id is null then return new; end if;
  if not exists (
    select 1 from public.loyalty_merchant_devices d
    where d.establishment_id = v_member.establishment_id and d.enabled
  ) then
    return new;
  end if;
  v_name := coalesce(nullif(trim(concat_ws(' ', v_member.first_name, v_member.last_name)), ''), 'Un client');
  v_reward := coalesce(new.reward_snapshot->>'description', 'sa récompense fidélité');
  insert into public.loyalty_merchant_push_queue (establishment_id, event_type, title, body, route)
  values (
    v_member.establishment_id,
    'reward_unlocked',
    'Récompense débloquée · Stamup',
    v_name || ' a débloqué : ' || v_reward,
    '#rewards'
  );
  return new;
end $$;
drop trigger if exists queue_merchant_reward_push on public.loyalty_rewards;
create trigger queue_merchant_reward_push after insert on public.loyalty_rewards
for each row execute function public._queue_merchant_reward_push();
revoke all on function public._queue_merchant_reward_push() from public, anon, authenticated;

notify pgrst, 'reload schema';
