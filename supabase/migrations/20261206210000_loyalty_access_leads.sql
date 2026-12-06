create table if not exists public.loyalty_access_leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  business_name text not null check (char_length(btrim(business_name)) between 2 and 120),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text not null,
  location text not null,
  latitude numeric,
  longitude numeric,
  location_accuracy integer,
  language text not null default 'fr' check (language in ('fr','en')),
  status text not null default 'new' check (status in ('new','contacted','qualified','onboarding','converted','closed')),
  admin_notes text,
  contacted_at timestamptz
);

alter table public.loyalty_access_leads enable row level security;
drop policy if exists "Public submits loyalty access leads" on public.loyalty_access_leads;
create policy "Public submits loyalty access leads" on public.loyalty_access_leads for insert to anon, authenticated with check (status = 'new' and admin_notes is null and contacted_at is null);
drop policy if exists "Platform admin manages loyalty access leads" on public.loyalty_access_leads;
create policy "Platform admin manages loyalty access leads" on public.loyalty_access_leads for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());

grant insert on public.loyalty_access_leads to anon, authenticated;
grant select, update, delete on public.loyalty_access_leads to authenticated;
create index if not exists loyalty_access_leads_created_idx on public.loyalty_access_leads(created_at desc);
create index if not exists loyalty_access_leads_status_idx on public.loyalty_access_leads(status, created_at desc);
notify pgrst, 'reload schema';
