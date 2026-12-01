-- Editable texts for the e-mails sent from the super admin (monthly analytics report, …).
-- Placeholders: {boucherie} {contact} {mois}
create table if not exists public.butcher_email_templates (
  key text primary key check (key in ('report')),
  subject text not null check (char_length(subject) between 3 and 200),
  intro text not null check (char_length(intro) <= 2000),
  cta_label text not null check (char_length(cta_label) between 2 and 60),
  closing text not null check (char_length(closing) <= 1000),
  updated_at timestamptz not null default now()
);
alter table public.butcher_email_templates enable row level security;
grant select, insert, update on table public.butcher_email_templates to authenticated;
drop policy if exists "Admin manages email templates" on public.butcher_email_templates;
create policy "Admin manages email templates" on public.butcher_email_templates for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());
insert into public.butcher_email_templates (key, subject, intro, cta_label, closing) values (
  'report',
  '{boucherie} — Votre rapport de {mois}',
  'Voici les résultats de votre site internet pour {mois}, comparés au mois précédent. Retrouvez le détail (sources de visites, recherches Google, pages les plus consultées) et nos recommandations dans votre espace.',
  'Voir mon rapport complet',
  'Une question sur ces chiffres ? Répondez simplement à cet e-mail, nous vous répondrons rapidement.'
) on conflict (key) do nothing;
notify pgrst, 'reload schema';
