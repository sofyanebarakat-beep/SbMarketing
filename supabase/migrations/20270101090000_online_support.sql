-- Online support window of the dashboard: every shop can write to Stamup and read the replies.
-- The full-page "Messagerie" stays a module of the packs (client_feature_access.support_chat), shown or hidden by the site.

drop policy if exists "support_messages_client_select" on public.client_support_messages;
create policy "support_messages_client_select" on public.client_support_messages
  for select to authenticated using (client_id = auth.uid());

create or replace function public.send_support_message(p_body text, p_client_id uuid default null)
returns public.client_support_messages
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_body text := trim(coalesce(p_body, ''));
  v_name text;
  v_row public.client_support_messages;
begin
  if v_uid is null then raise exception 'auth_required'; end if;
  if char_length(v_body) < 1 or char_length(v_body) > 4000 then raise exception 'invalid_message'; end if;

  if public.is_platform_admin() then
    if p_client_id is null then raise exception 'client_id_required'; end if;
    insert into public.client_support_messages (client_id, sender_role, sender_id, sender_name, body, read_by_client, read_by_admin)
    values (p_client_id, 'admin', v_uid, 'Équipe Stamup', v_body, false, true) returning * into v_row;
    insert into public.client_notifications (client_id, kind, title, body, route)
    values (p_client_id, 'support_chat', 'Nouveau message de votre équipe Stamup', left(v_body, 140), '#chat');
  else
    -- Only the owner of a shop has a conversation (not its staff): the shop is always the signed-in account.
    select coalesce(nullif(trim(business_name), ''), 'Client') into v_name from public.butcher_profiles where id = v_uid;
    if not found then raise exception 'shop_required'; end if;
    if (select count(*) from public.client_support_messages
        where client_id = v_uid and sender_role = 'client' and created_at > now() - interval '10 minutes') >= 30 then
      raise exception 'too_many_messages';
    end if;
    insert into public.client_support_messages (client_id, sender_role, sender_id, sender_name, body, read_by_client, read_by_admin)
    values (v_uid, 'client', v_uid, v_name, v_body, true, false) returning * into v_row;
  end if;
  return v_row;
end;
$$;
revoke execute on function public.send_support_message(text, uuid) from public, anon;
grant execute on function public.send_support_message(text, uuid) to authenticated, service_role;

-- Articles and links that Stamup adds from Super admin > Support en ligne > Ressources.
create table if not exists public.support_resources (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 2 and 120),
  summary text check (char_length(summary) <= 200),
  body text check (char_length(body) <= 8000),
  url text check (url ~* '^https?://[^\s]+$' and char_length(url) <= 500),
  position integer not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint support_resources_content check (coalesce(trim(body), '') <> '' or url is not null)
);
alter table public.support_resources enable row level security;
revoke all on public.support_resources from anon;
grant select, insert, update, delete on public.support_resources to authenticated;
drop policy if exists "support_resources_read" on public.support_resources;
create policy "support_resources_read" on public.support_resources
  for select to authenticated using (published or public.is_platform_admin());
drop policy if exists "support_resources_admin" on public.support_resources;
create policy "support_resources_admin" on public.support_resources
  for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());
