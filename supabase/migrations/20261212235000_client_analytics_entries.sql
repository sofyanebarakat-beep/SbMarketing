-- Per-client Analytics visitor & traffic tracking entries managed by Super Admin.
-- Enforces per-client ownership and the 'analytics' feature permission via RLS.
-- Safe to run more than once.

create table if not exists public.client_analytics_entries (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.butcher_profiles(id) on delete cascade,
  entry_date date not null,
  visitors integer not null default 0 check (visitors >= 0),
  page_views integer not null default 0 check (page_views >= 0),
  calls integer not null default 0 check (calls >= 0),
  directions integer not null default 0 check (directions >= 0),
  leads integer not null default 0 check (leads >= 0),
  source_google integer not null default 0 check (source_google >= 0),
  source_social integer not null default 0 check (source_social >= 0),
  source_direct integer not null default 0 check (source_direct >= 0),
  notes text check (char_length(notes) <= 2000),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique(client_id, entry_date)
);
create index if not exists client_analytics_entries_client_date_idx
  on public.client_analytics_entries(client_id, entry_date desc);

alter table public.client_analytics_entries enable row level security;
grant select, insert, update, delete on public.client_analytics_entries to authenticated;

drop policy if exists "Clients read own analytics entries" on public.client_analytics_entries;
create policy "Clients read own analytics entries" on public.client_analytics_entries
  for select to authenticated using (
    (client_id = auth.uid() and public.client_has_feature(auth.uid(), 'analytics'))
    or public.is_platform_admin()
  );

drop policy if exists "Admins manage analytics entries" on public.client_analytics_entries;
create policy "Admins manage analytics entries" on public.client_analytics_entries
  for all to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

notify pgrst, 'reload schema';
