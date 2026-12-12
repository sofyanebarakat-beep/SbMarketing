-- Client Credits & Website Change Requests (task management between Client and Super Admin)
-- Enforces server-side feature gating via client_feature_access.credits and RLS.

alter table public.client_feature_access
  add column if not exists credits boolean not null default false;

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
    else false
  end;
$$;

-- 1. Credit balances per client
create table if not exists public.client_credit_balances (
  client_id uuid primary key references public.butcher_profiles(id) on delete cascade,
  credits_total integer not null default 0 check (credits_total >= 0),
  credits_used integer not null default 0 check (credits_used >= 0),
  plan_label text not null default 'Pack Crédits',
  updated_by uuid,
  updated_at timestamptz not null default now()
);

alter table public.client_credit_balances enable row level security;

drop policy if exists "credit_balances_client_select" on public.client_credit_balances;
create policy "credit_balances_client_select"
  on public.client_credit_balances
  for select
  to authenticated
  using (
    client_id = auth.uid()
    and public.client_has_feature(auth.uid(), 'credits')
  );

drop policy if exists "credit_balances_admin_all" on public.client_credit_balances;
create policy "credit_balances_admin_all"
  on public.client_credit_balances
  for all
  to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

-- 2. Client requests / tasks
create table if not exists public.client_credit_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.butcher_profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 180),
  category text not null default 'website_update' check (category in ('website_update','content_change','new_section','seo_update','bug_fix','other')),
  priority text not null default 'normal' check (priority in ('normal','urgent')),
  page_url text,
  description text not null check (char_length(trim(description)) between 3 and 4000),
  status text not null default 'pending' check (status in ('pending','in_progress','in_review','completed','cancelled')),
  credits_cost integer not null default 1 check (credits_cost >= 0),
  credits_charged boolean not null default false,
  admin_reply text,
  client_feedback text,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_client_credit_requests_client
  on public.client_credit_requests (client_id, created_at desc);

alter table public.client_credit_requests enable row level security;

drop policy if exists "credit_requests_client_select" on public.client_credit_requests;
create policy "credit_requests_client_select"
  on public.client_credit_requests
  for select
  to authenticated
  using (
    client_id = auth.uid()
    and public.client_has_feature(auth.uid(), 'credits')
  );

drop policy if exists "credit_requests_client_insert" on public.client_credit_requests;
create policy "credit_requests_client_insert"
  on public.client_credit_requests
  for insert
  to authenticated
  with check (
    client_id = auth.uid()
    and public.client_has_feature(auth.uid(), 'credits')
    and status = 'pending'
    and credits_charged = false
  );

drop policy if exists "credit_requests_admin_all" on public.client_credit_requests;
create policy "credit_requests_admin_all"
  on public.client_credit_requests
  for all
  to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

-- 3. Safe client feedback RPC (client cannot alter credits_cost or status directly)
create or replace function public.client_reply_credit_request(
  p_request_id uuid,
  p_feedback text
)
returns public.client_credit_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.client_credit_requests;
begin
  if not public.client_has_feature(auth.uid(), 'credits') then
    raise exception 'Credits feature not enabled';
  end if;

  update public.client_credit_requests
  set client_feedback = nullif(trim(p_feedback), ''),
      updated_by = auth.uid(),
      updated_at = now()
  where id = p_request_id
    and client_id = auth.uid()
  returning * into v_row;

  if v_row.id is null then
    raise exception 'Request not found';
  end if;

  return v_row;
end;
$$;

-- 4. Atomic Super Admin update + credit deduction/refund + client notification
create or replace function public.admin_update_credit_request(
  p_request_id uuid,
  p_status text,
  p_credits_cost integer,
  p_admin_reply text
)
returns public.client_credit_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cur public.client_credit_requests;
  v_next public.client_credit_requests;
  v_cost integer := greatest(coalesce(p_credits_cost, 1), 0);
  v_should_charge boolean := p_status in ('in_progress', 'in_review', 'completed');
  v_status_label text;
begin
  if not public.is_platform_admin() then
    raise exception 'Forbidden';
  end if;

  select * into v_cur from public.client_credit_requests where id = p_request_id for update;
  if v_cur.id is null then
    raise exception 'Request not found';
  end if;

  insert into public.client_credit_balances (client_id, credits_total, credits_used, updated_by, updated_at)
  values (v_cur.client_id, 0, 0, auth.uid(), now())
  on conflict (client_id) do nothing;

  if v_should_charge and not v_cur.credits_charged then
    update public.client_credit_balances
    set credits_used = credits_used + v_cost,
        updated_by = auth.uid(),
        updated_at = now()
    where client_id = v_cur.client_id;
  elsif v_should_charge and v_cur.credits_charged and v_cost <> v_cur.credits_cost then
    update public.client_credit_balances
    set credits_used = greatest(0, credits_used - v_cur.credits_cost + v_cost),
        updated_by = auth.uid(),
        updated_at = now()
    where client_id = v_cur.client_id;
  elsif not v_should_charge and v_cur.credits_charged then
    update public.client_credit_balances
    set credits_used = greatest(0, credits_used - v_cur.credits_cost),
        updated_by = auth.uid(),
        updated_at = now()
    where client_id = v_cur.client_id;
  end if;

  update public.client_credit_requests
  set status = p_status,
      credits_cost = v_cost,
      credits_charged = v_should_charge,
      admin_reply = nullif(trim(p_admin_reply), ''),
      updated_by = auth.uid(),
      updated_at = now()
  where id = p_request_id
  returning * into v_next;

  v_status_label := case p_status
    when 'in_progress' then 'En cours'
    when 'in_review' then 'Prêt à vérifier'
    when 'completed' then 'Terminée'
    when 'cancelled' then 'Annulée'
    else 'Mise à jour'
  end;

  insert into public.client_notifications (client_id, kind, title, body, route)
  values (
    v_cur.client_id,
    'credit_request',
    'Demande « ' || left(v_cur.title, 80) || ' » : ' || v_status_label,
    coalesce(nullif(trim(p_admin_reply), ''), 'Votre demande a été mise à jour par notre équipe.'),
    '#credits'
  );

  return v_next;
end;
$$;

grant select on public.client_credit_balances to authenticated;
grant insert, update, delete on public.client_credit_balances to authenticated;
grant select, insert, update, delete on public.client_credit_requests to authenticated;
grant execute on function public.client_reply_credit_request(uuid, text) to authenticated;
grant execute on function public.admin_update_credit_request(uuid, text, integer, text) to authenticated;
