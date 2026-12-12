-- Super Admin push broadcasts to Stamup Business merchant phones.
-- Safe to run more than once.

drop policy if exists "Platform admins read merchant devices" on public.loyalty_merchant_devices;
create policy "Platform admins read merchant devices" on public.loyalty_merchant_devices
  for select to authenticated
  using (public.is_platform_admin());

create table if not exists public.loyalty_merchant_broadcasts (
  id uuid primary key default gen_random_uuid(),
  sent_by uuid references auth.users(id) on delete set null,
  audience text not null check (audience in ('all','inactive_14d','missing_setup','single')),
  target_establishment_id uuid references public.butcher_profiles(id) on delete set null,
  title text not null check (char_length(title) between 2 and 120),
  body text not null check (char_length(body) between 2 and 300),
  route text not null default '#overview',
  targeted_shops integer not null default 0,
  targeted_devices integer not null default 0,
  sent_count integer not null default 0,
  failed_count integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.loyalty_merchant_broadcasts enable row level security;
drop policy if exists "Platform admins read merchant broadcasts" on public.loyalty_merchant_broadcasts;
create policy "Platform admins read merchant broadcasts" on public.loyalty_merchant_broadcasts
  for select to authenticated
  using (public.is_platform_admin());
grant select on public.loyalty_merchant_broadcasts to authenticated;

notify pgrst, 'reload schema';
