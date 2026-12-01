-- One-click dashboard access links sent by e-mail (client onboarding + monthly reports).
-- Only the SHA-256 of the token is stored. No RLS policy: only the service role
-- (edge functions butcher-admin / butcher-access) can read or write this table.
create table if not exists public.butcher_access_links (
  id uuid primary key default gen_random_uuid(),
  butcher_id uuid not null references public.butcher_profiles(id) on delete cascade,
  token_hash text not null unique,
  purpose text not null check (purpose in ('welcome','access','report')),
  redirect_path text not null default '/dashboard/' check (redirect_path ~ '^/dashboard/'),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  use_count integer not null default 0,
  last_used_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists butcher_access_links_butcher_idx on public.butcher_access_links(butcher_id, created_at desc);
alter table public.butcher_access_links enable row level security;
revoke all on table public.butcher_access_links from anon, authenticated;

-- Contact name shown in e-mails ("Bonjour Karim,")
alter table public.butcher_profiles add column if not exists contact_name text check (contact_name is null or char_length(contact_name) <= 120);

-- Log of e-mails sent from the super admin
create table if not exists public.butcher_email_log (
  id uuid primary key default gen_random_uuid(),
  butcher_id uuid not null references public.butcher_profiles(id) on delete cascade,
  kind text not null check (kind in ('welcome','access','report')),
  recipient text not null,
  subject text not null,
  month date,
  resend_id text,
  sent_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists butcher_email_log_idx on public.butcher_email_log(butcher_id, created_at desc);
alter table public.butcher_email_log enable row level security;
grant select on table public.butcher_email_log to authenticated;
drop policy if exists "Platform admin reads email log" on public.butcher_email_log;
create policy "Platform admin reads email log" on public.butcher_email_log for select to authenticated using (public.is_platform_admin());

notify pgrst, 'reload schema';
