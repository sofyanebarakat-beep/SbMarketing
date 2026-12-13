-- Messagerie Directe (Support / Chat) between Client and Super Admin team.
-- Server-side feature gating via client_feature_access.support_chat and RLS.

alter table public.client_feature_access
  add column if not exists support_chat boolean not null default false;

create or replace function public.client_has_feature(p_client_id uuid, p_feature text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case p_feature
    when 'loyalty' then coalesce((select loyalty from public.client_feature_access where client_id = p_client_id), true)
    when 'analytics' then coalesce((select analytics from public.client_feature_access where client_id = p_client_id), false)
    when 'seo_geo' then coalesce((select seo_geo from public.client_feature_access where client_id = p_client_id), false)
    when 'social_media' then coalesce((select social_media from public.client_feature_access where client_id = p_client_id), false)
    when 'content_calendar' then coalesce((select content_calendar from public.client_feature_access where client_id = p_client_id), false)
    when 'credits' then coalesce((select credits from public.client_feature_access where client_id = p_client_id), false)
    when 'google_reviews' then coalesce((select google_reviews from public.client_feature_access where client_id = p_client_id), false)
    when 'ads' then coalesce((select ads from public.client_feature_access where client_id = p_client_id), false)
    when 'team' then coalesce((select team from public.client_feature_access where client_id = p_client_id), false)
    when 'support_chat' then coalesce((select support_chat from public.client_feature_access where client_id = p_client_id), false)
    else false
  end;
$$;

create table if not exists public.client_support_messages (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.butcher_profiles(id) on delete cascade,
  sender_role text not null check (sender_role in ('client', 'admin')),
  sender_id uuid,
  sender_name text,
  body text not null check (char_length(trim(body)) between 1 and 4000),
  read_by_client boolean not null default false,
  read_by_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_client_support_messages_client_created
  on public.client_support_messages (client_id, created_at asc);

alter table public.client_support_messages enable row level security;

drop policy if exists "support_messages_client_select" on public.client_support_messages;
create policy "support_messages_client_select"
  on public.client_support_messages
  for select
  to authenticated
  using (
    client_id = auth.uid()
    and public.client_has_feature(auth.uid(), 'support_chat')
  );

drop policy if exists "support_messages_admin_all" on public.client_support_messages;
create policy "support_messages_admin_all"
  on public.client_support_messages
  for all
  to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

create or replace function public.send_support_message(
  p_body text,
  p_client_id uuid default null
)
returns public.client_support_messages
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := public.is_platform_admin();
  v_target uuid;
  v_body text := trim(coalesce(p_body, ''));
  v_name text;
  v_row public.client_support_messages;
begin
  if v_uid is null then
    raise exception 'auth_required';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 4000 then
    raise exception 'invalid_message';
  end if;

  if v_is_admin then
    if p_client_id is null then
      raise exception 'client_id_required';
    end if;
    v_target := p_client_id;
    v_name := 'Équipe Stamup';
    insert into public.client_support_messages (
      client_id, sender_role, sender_id, sender_name, body, read_by_client, read_by_admin
    ) values (
      v_target, 'admin', v_uid, v_name, v_body, false, true
    ) returning * into v_row;

    insert into public.client_notifications (client_id, kind, title, body, route)
    values (
      v_target,
      'support_chat',
      'Nouveau message de votre équipe Stamup',
      left(v_body, 140),
      '#chat'
    );
  else
    if not public.client_has_feature(v_uid, 'support_chat') then
      raise exception 'feature_not_enabled';
    end if;
    v_target := v_uid;
    select coalesce(nullif(trim(business_name), ''), 'Client') into v_name
    from public.butcher_profiles where id = v_uid;
    insert into public.client_support_messages (
      client_id, sender_role, sender_id, sender_name, body, read_by_client, read_by_admin
    ) values (
      v_target, 'client', v_uid, coalesce(v_name, 'Client'), v_body, true, false
    ) returning * into v_row;
  end if;

  return v_row;
end;
$$;

create or replace function public.mark_support_messages_read(p_client_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer := 0;
begin
  if v_uid is null then
    return 0;
  end if;

  if public.is_platform_admin() and p_client_id is not null then
    update public.client_support_messages
    set read_by_admin = true
    where client_id = p_client_id and read_by_admin = false;
    get diagnostics v_count = row_count;
  else
    update public.client_support_messages
    set read_by_client = true
    where client_id = v_uid and read_by_client = false;
    get diagnostics v_count = row_count;
  end if;

  return v_count;
end;
$$;

grant select on public.client_support_messages to authenticated;
grant insert, update, delete on public.client_support_messages to authenticated;
grant execute on function public.send_support_message(text, uuid) to authenticated;
grant execute on function public.mark_support_messages_read(uuid) to authenticated;
