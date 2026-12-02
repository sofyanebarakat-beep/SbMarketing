-- Content calendar: Meta-style posts, approval e-mails, reject decision, privacy fixes.

-- 1. Formats / statuses / platforms
alter table public.butcher_content_items drop constraint if exists butcher_content_items_content_type_check;
alter table public.butcher_content_items add constraint butcher_content_items_content_type_check
  check (content_type in ('post','carousel','reel','story','article','promotion','email','google_business'));
alter table public.butcher_content_items drop constraint if exists butcher_content_items_status_check;
alter table public.butcher_content_items add constraint butcher_content_items_status_check
  check (status in ('draft','preparing','awaiting_approval','changes_requested','approved','rejected','scheduled','published'));
alter table public.butcher_content_items add column if not exists platforms text[] not null default array['Instagram']::text[];
alter table public.butcher_content_items add column if not exists sent_for_approval_at timestamptz;
alter table public.butcher_content_items add column if not exists decided_at timestamptz;

-- 2. Internal notes move to an admin-only table (RLS cannot hide one column from the owner)
create table if not exists public.butcher_content_admin_notes (
  content_id uuid primary key references public.butcher_content_items(id) on delete cascade,
  notes text, updated_at timestamptz not null default now()
);
alter table public.butcher_content_admin_notes enable row level security;
grant select, insert, update, delete on public.butcher_content_admin_notes to authenticated;
drop policy if exists "Admin manages content notes" on public.butcher_content_admin_notes;
create policy "Admin manages content notes" on public.butcher_content_admin_notes for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='butcher_content_items' and column_name='internal_notes') then
    insert into public.butcher_content_admin_notes(content_id, notes)
      select id, internal_notes from public.butcher_content_items where nullif(btrim(internal_notes),'') is not null
      on conflict (content_id) do nothing;
    alter table public.butcher_content_items drop column internal_notes;
  end if;
end $$;

-- 3. Clients only see content that is visible AND has been sent to them (drafts stay private)
drop policy if exists "Owners read butcher_content_items" on public.butcher_content_items;
create policy "Owners read butcher_content_items" on public.butcher_content_items for select to authenticated
  using ((butcher_id = auth.uid() and client_visible and status not in ('draft','preparing')) or public.is_platform_admin());

-- 4. Client decision: approve / ask for changes / reject
create or replace function public.respond_to_butcher_content(p_content uuid, p_decision text, p_comment text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare item butcher_content_items; note text := nullif(btrim(coalesce(p_comment,'')),'');
begin
  select * into item from butcher_content_items
   where id = p_content and butcher_id = auth.uid() and client_visible and status not in ('draft','preparing','published')
   for update;
  if item.id is null then raise exception 'not found'; end if;
  if p_decision not in ('approved','changes_requested','rejected') then raise exception 'invalid decision'; end if;
  if p_decision = 'changes_requested' and note is null then raise exception 'comment required'; end if;
  update butcher_content_items set status = p_decision, decided_at = now(),
         client_notes = coalesce(note, client_notes), updated_at = now() where id = item.id;
  insert into butcher_content_comments(content_id, butcher_id, author_id, author_role, body)
  values (item.id, item.butcher_id, auth.uid(), 'client',
    case p_decision when 'approved' then '✅ Contenu validé.' || coalesce(E'\n' || note, '')
                    when 'rejected' then '⛔ Contenu refusé.' || coalesce(E'\n' || note, '')
                    else '✏️ Modification demandée :' || E'\n' || note end);
  return true;
end $$;
grant execute on function public.respond_to_butcher_content(uuid, text, text) to authenticated;

-- 5. E-mail kinds / access-link purposes for approval e-mails
alter table public.butcher_access_links drop constraint if exists butcher_access_links_purpose_check;
alter table public.butcher_access_links add constraint butcher_access_links_purpose_check check (purpose in ('welcome','access','report','content'));
alter table public.butcher_email_log drop constraint if exists butcher_email_log_kind_check;
-- Keep the already-supported custom admin messages while adding content approval.
alter table public.butcher_email_log add constraint butcher_email_log_kind_check check (kind in ('welcome','access','report','content','custom'));

notify pgrst, 'reload schema';

-- 6. Editable texts for the approval e-mail
alter table public.butcher_email_templates drop constraint if exists butcher_email_templates_key_check;
alter table public.butcher_email_templates add constraint butcher_email_templates_key_check check (key in ('report','content'));
insert into public.butcher_email_templates (key, subject, intro, cta_label, closing) values (
  'content', '{boucherie} — Vos contenus à valider',
  'Nous avons préparé vos prochaines publications. Vous pouvez les valider, demander une modification ou les refuser en un clic.',
  'Voir et valider mes contenus',
  'Sans retour de votre part, nous vous relancerons avant la date de publication.'
) on conflict (key) do nothing;
notify pgrst, 'reload schema';
