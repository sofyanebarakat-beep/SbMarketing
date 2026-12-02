-- Superadmin outreach list and campaign history for Les Artisans Bouchers.
create table if not exists public.butcher_marketing_contacts (
  id uuid primary key default gen_random_uuid(),
  business_name text not null check (char_length(btrim(business_name)) between 2 and 120),
  email text not null,
  unsubscribed_at timestamptz,
  last_sent_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists butcher_marketing_contacts_email_key
  on public.butcher_marketing_contacts (lower(email));

create table if not exists public.butcher_marketing_settings (
  key text primary key,
  subject text not null,
  body text not null,
  cta_label text not null,
  cta_url text not null,
  footer_image_url text,
  updated_by uuid,
  updated_at timestamptz not null default now()
);

create table if not exists public.butcher_marketing_sends (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.butcher_marketing_contacts(id) on delete cascade,
  recipient text not null,
  subject text not null,
  resend_id text,
  status text not null check (status in ('sent','failed')),
  error_message text,
  sent_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists butcher_marketing_sends_created_idx
  on public.butcher_marketing_sends (created_at desc);

insert into public.butcher_marketing_settings (key, subject, body, cta_label, cta_url)
values (
  'loyalty_launch',
  'Une carte de fidélité digitale gratuite pour votre boucherie',
  E'Et si chaque visite donnait à vos clients une raison de revenir ?\n\nLes Artisans Bouchers, by SB Marketing, vous propose une carte de fidélité digitale spécialement conçue pour votre boucherie.\n\nUn simple QR code suffit pour transformer chaque visite en récompense.\n\nPourquoi l’adopter ?\n\n• 100 % gratuit\n• Aucune application à télécharger\n• Récompenses personnalisables\n• Suivi et relance de vos clients\n• Installation simple et rapide\n\nFidélisez vos clients, simplement.\n\nÀ bientôt,\n\nL’équipe Les Artisans Bouchers\nBy SB Marketing',
  'Activer ma carte gratuitement',
  'https://butcher.sbmarketing.fr/'
)
on conflict (key) do nothing;

alter table public.butcher_marketing_contacts enable row level security;
alter table public.butcher_marketing_settings enable row level security;
alter table public.butcher_marketing_sends enable row level security;
grant select, insert, update, delete on public.butcher_marketing_contacts to authenticated;
grant select, insert, update on public.butcher_marketing_settings to authenticated;
grant select on public.butcher_marketing_sends to authenticated;

drop policy if exists "Platform admin manages marketing contacts" on public.butcher_marketing_contacts;
create policy "Platform admin manages marketing contacts" on public.butcher_marketing_contacts
  for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());
drop policy if exists "Platform admin manages marketing settings" on public.butcher_marketing_settings;
create policy "Platform admin manages marketing settings" on public.butcher_marketing_settings
  for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());
drop policy if exists "Platform admin reads marketing sends" on public.butcher_marketing_sends;
create policy "Platform admin reads marketing sends" on public.butcher_marketing_sends
  for select to authenticated using (public.is_platform_admin());

notify pgrst, 'reload schema';
