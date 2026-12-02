-- Client comments on content become admin to-do tasks (calendar "À faire" list).
alter table public.butcher_content_comments add column if not exists resolved_at timestamptz;
alter table public.butcher_content_comments add column if not exists resolved_by uuid;

-- Plain approvals need no action: mark them done right away.
create or replace function public.butcher_content_comment_autoresolve() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.author_role <> 'client' or btrim(new.body) = '✅ Contenu validé.' then
    new.resolved_at := coalesce(new.resolved_at, now());
  end if;
  return new;
end $$;
drop trigger if exists butcher_content_comment_autoresolve on public.butcher_content_comments;
create trigger butcher_content_comment_autoresolve before insert on public.butcher_content_comments
  for each row execute function public.butcher_content_comment_autoresolve();

update public.butcher_content_comments set resolved_at = created_at
 where resolved_at is null and (author_role <> 'client' or btrim(body) = '✅ Contenu validé.');

create index if not exists butcher_content_comments_open_idx
  on public.butcher_content_comments(butcher_id, created_at desc) where resolved_at is null and author_role = 'client';
