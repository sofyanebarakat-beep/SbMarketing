-- Phase 1: secure, multi-tenant loyalty programme foundation.
-- Critical balances, visits and rewards are intentionally not writable from the browser.

create extension if not exists pgcrypto;

do $$ begin
  create type public.loyalty_program_status as enum ('not_activated','configuring','active','suspended');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.loyalty_validation_mode as enum ('automatic','merchant_approval');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.loyalty_reward_type as enum ('fixed_discount','percentage_discount','free_product','custom');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.loyalty_visit_status as enum ('pending','approved','rejected');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.loyalty_reward_status as enum ('available','redemption_pending','redeemed','expired','cancelled');
exception when duplicate_object then null; end $$;

create table if not exists public.loyalty_programs (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null unique references public.butcher_profiles(id) on delete cascade,
  public_token text not null unique default encode(extensions.gen_random_bytes(24), 'hex') check (char_length(public_token) >= 32),
  name text not null default 'Ma carte de fidélité' check (char_length(name) between 2 and 120),
  status public.loyalty_program_status not null default 'not_activated',
  validation_mode public.loyalty_validation_mode not null default 'merchant_approval',
  geofence_radius integer not null default 100 check (geofence_radius between 50 and 2000),
  location_accuracy_threshold integer not null default 150 check (location_accuracy_threshold between 20 and 2000),
  timezone text not null default 'Europe/Paris' check (timezone = 'Europe/Paris'),
  activated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.loyalty_program_versions (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.loyalty_programs(id) on delete cascade,
  version_number integer not null default 1 check (version_number > 0),
  points_required integer not null check (points_required in (5,8,10,12,15)),
  reward_type public.loyalty_reward_type not null,
  reward_value numeric(10,2) check (reward_value is null or reward_value >= 0),
  reward_description text not null check (char_length(reward_description) between 2 and 300),
  terms text,
  effective_from timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (program_id, version_number)
);

create table if not exists public.loyalty_memberships (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.butcher_profiles(id) on delete cascade,
  customer_id uuid not null references auth.users(id) on delete cascade,
  points_balance integer not null default 0 check (points_balance >= 0),
  enrolled_at timestamptz not null default now(),
  last_visit_at timestamptz,
  status text not null default 'active' check (status in ('active','suspended','deleted')),
  is_test boolean not null default false,
  unique (establishment_id, customer_id, is_test)
);

create table if not exists public.loyalty_visits (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.butcher_profiles(id) on delete cascade,
  customer_id uuid not null references auth.users(id) on delete cascade,
  membership_id uuid not null references public.loyalty_memberships(id) on delete cascade,
  local_visit_date date not null,
  requested_at timestamptz not null default now(),
  approved_at timestamptz,
  validation_method public.loyalty_validation_mode not null,
  status public.loyalty_visit_status not null default 'pending',
  rejection_reason text,
  approved_by uuid references auth.users(id) on delete set null,
  risk_signals jsonb not null default '{}'::jsonb,
  is_test boolean not null default false
);
create unique index if not exists loyalty_one_approved_visit_per_day
  on public.loyalty_visits (establishment_id, customer_id, local_visit_date, is_test)
  where status = 'approved';

create table if not exists public.loyalty_rewards (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.loyalty_memberships(id) on delete cascade,
  program_version_id uuid not null references public.loyalty_program_versions(id),
  reward_snapshot jsonb not null,
  status public.loyalty_reward_status not null default 'available',
  unlocked_at timestamptz not null default now(),
  redeemed_at timestamptz,
  redeemed_by uuid references auth.users(id) on delete set null,
  is_test boolean not null default false
);

create table if not exists public.loyalty_point_transactions (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.loyalty_memberships(id) on delete cascade,
  visit_id uuid references public.loyalty_visits(id),
  reward_id uuid references public.loyalty_rewards(id),
  points_delta integer not null check (points_delta <> 0),
  transaction_type text not null check (transaction_type in ('visit','reward_unlock','manual_adjustment','reconciliation')),
  reason text,
  performed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.loyalty_redemption_sessions (
  id uuid primary key default gen_random_uuid(),
  reward_id uuid not null references public.loyalty_rewards(id) on delete cascade,
  hashed_code text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.loyalty_scan_events (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.butcher_profiles(id) on delete cascade,
  event_type text not null,
  session_reference uuid,
  occurred_at timestamptz not null default now(),
  is_test boolean not null default false
);

create table if not exists public.loyalty_consents (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.loyalty_memberships(id) on delete cascade,
  consent_type text not null check (consent_type in ('email_marketing','sms_marketing','privacy_notice')),
  consent_status boolean not null,
  policy_version text not null,
  recorded_at timestamptz not null default now()
);

create table if not exists public.loyalty_audit_logs (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.butcher_profiles(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  entity_reference text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists loyalty_memberships_establishment_idx on public.loyalty_memberships(establishment_id, is_test);
create index if not exists loyalty_visits_establishment_date_idx on public.loyalty_visits(establishment_id, local_visit_date desc, is_test);
create index if not exists loyalty_rewards_membership_idx on public.loyalty_rewards(membership_id, status);
create index if not exists loyalty_point_transactions_membership_idx on public.loyalty_point_transactions(membership_id, created_at desc);
create index if not exists loyalty_scan_events_establishment_idx on public.loyalty_scan_events(establishment_id, occurred_at desc, is_test);
create index if not exists loyalty_audit_logs_establishment_idx on public.loyalty_audit_logs(establishment_id, created_at desc);

alter table public.loyalty_programs enable row level security;
alter table public.loyalty_program_versions enable row level security;
alter table public.loyalty_memberships enable row level security;
alter table public.loyalty_visits enable row level security;
alter table public.loyalty_rewards enable row level security;
alter table public.loyalty_point_transactions enable row level security;
alter table public.loyalty_redemption_sessions enable row level security;
alter table public.loyalty_scan_events enable row level security;
alter table public.loyalty_consents enable row level security;
alter table public.loyalty_audit_logs enable row level security;

revoke all on public.loyalty_programs, public.loyalty_program_versions, public.loyalty_memberships,
  public.loyalty_visits, public.loyalty_rewards, public.loyalty_point_transactions,
  public.loyalty_redemption_sessions, public.loyalty_scan_events, public.loyalty_consents,
  public.loyalty_audit_logs from anon, authenticated;
grant select on public.loyalty_programs, public.loyalty_program_versions, public.loyalty_memberships,
  public.loyalty_visits, public.loyalty_rewards, public.loyalty_point_transactions,
  public.loyalty_scan_events, public.loyalty_consents to authenticated;

drop policy if exists "Owners read loyalty programmes" on public.loyalty_programs;
create policy "Owners read loyalty programmes" on public.loyalty_programs for select to authenticated
  using (establishment_id = (select auth.uid()));
drop policy if exists "Owners read programme versions" on public.loyalty_program_versions;
create policy "Owners read programme versions" on public.loyalty_program_versions for select to authenticated
  using (exists (select 1 from public.loyalty_programs p where p.id = program_id and p.establishment_id = (select auth.uid())));
drop policy if exists "Owners and customers read memberships" on public.loyalty_memberships;
create policy "Owners and customers read memberships" on public.loyalty_memberships for select to authenticated
  using (establishment_id = (select auth.uid()) or customer_id = (select auth.uid()));
drop policy if exists "Owners and customers read visits" on public.loyalty_visits;
create policy "Owners and customers read visits" on public.loyalty_visits for select to authenticated
  using (establishment_id = (select auth.uid()) or customer_id = (select auth.uid()));
drop policy if exists "Owners and customers read rewards" on public.loyalty_rewards;
create policy "Owners and customers read rewards" on public.loyalty_rewards for select to authenticated
  using (exists (select 1 from public.loyalty_memberships m where m.id = membership_id and (m.establishment_id = (select auth.uid()) or m.customer_id = (select auth.uid()))));
drop policy if exists "Owners and customers read point ledger" on public.loyalty_point_transactions;
create policy "Owners and customers read point ledger" on public.loyalty_point_transactions for select to authenticated
  using (exists (select 1 from public.loyalty_memberships m where m.id = membership_id and (m.establishment_id = (select auth.uid()) or m.customer_id = (select auth.uid()))));
drop policy if exists "Owners read scan events" on public.loyalty_scan_events;
create policy "Owners read scan events" on public.loyalty_scan_events for select to authenticated
  using (establishment_id = (select auth.uid()));
drop policy if exists "Customers read consents" on public.loyalty_consents;
create policy "Customers read consents" on public.loyalty_consents for select to authenticated
  using (exists (select 1 from public.loyalty_memberships m where m.id = membership_id and m.customer_id = (select auth.uid())));

create or replace function public.save_my_loyalty_program_draft(
  p_name text,
  p_points_required integer,
  p_reward_type public.loyalty_reward_type,
  p_reward_value numeric,
  p_reward_description text,
  p_terms text,
  p_validation_mode public.loyalty_validation_mode default 'merchant_approval',
  p_geofence_radius integer default 100
) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_user uuid := auth.uid(); v_program public.loyalty_programs; v_version integer;
begin
  if v_user is null or not exists (select 1 from public.butcher_profiles where id = v_user) then raise exception 'merchant_auth_required'; end if;
  if p_points_required not in (5,8,10,12,15) then raise exception 'invalid_points_required'; end if;
  insert into public.loyalty_programs (establishment_id,name,status,validation_mode,geofence_radius)
  values (v_user,trim(p_name),'configuring',p_validation_mode,p_geofence_radius)
  on conflict (establishment_id) do update set name=excluded.name,
    status=case when loyalty_programs.status='active' then loyalty_programs.status else 'configuring' end,
    validation_mode=excluded.validation_mode,geofence_radius=excluded.geofence_radius,updated_at=now()
  returning * into v_program;
  select coalesce(max(version_number),0)+1 into v_version from public.loyalty_program_versions where program_id=v_program.id;
  insert into public.loyalty_program_versions(program_id,version_number,points_required,reward_type,reward_value,reward_description,terms,effective_from)
  values(v_program.id,v_version,p_points_required,p_reward_type,p_reward_value,trim(p_reward_description),nullif(trim(p_terms),''),now());
  insert into public.loyalty_audit_logs(establishment_id,actor_id,event_type,entity_reference,metadata)
  values(v_user,v_user,'programme_draft_saved',v_program.id::text,jsonb_build_object('version',v_version));
  return jsonb_build_object('id',v_program.id,'public_token',v_program.public_token,'status',v_program.status,'version',v_version);
end $$;

create or replace function public.activate_my_loyalty_program()
returns jsonb language plpgsql security definer set search_path = public
as $$
declare v_user uuid := auth.uid(); v_program public.loyalty_programs;
begin
  if v_user is null then raise exception 'merchant_auth_required'; end if;
  select * into v_program from public.loyalty_programs where establishment_id=v_user for update;
  if v_program.id is null then raise exception 'programme_configuration_required'; end if;
  if not exists(select 1 from public.loyalty_program_versions where program_id=v_program.id) then raise exception 'reward_configuration_required'; end if;
  update public.loyalty_programs set status='active',activated_at=coalesce(activated_at,now()),updated_at=now()
    where id=v_program.id returning * into v_program;
  insert into public.loyalty_audit_logs(establishment_id,actor_id,event_type,entity_reference)
  values(v_user,v_user,'programme_activated',v_program.id::text);
  return jsonb_build_object('id',v_program.id,'public_token',v_program.public_token,'status',v_program.status,'activated_at',v_program.activated_at);
end $$;

create or replace function public.get_public_loyalty_program(p_public_token text)
returns jsonb language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('public_token',p.public_token,'status',p.status,'name',p.name,
    'business_name',b.business_name,'logo_url',b.image_url,'city',b.city,
    'points_required',v.points_required,'reward_type',v.reward_type,
    'reward_value',v.reward_value,'reward_description',v.reward_description,'terms',v.terms)
  from public.loyalty_programs p join public.butcher_profiles b on b.id=p.establishment_id
  join lateral (select * from public.loyalty_program_versions x where x.program_id=p.id order by x.version_number desc limit 1) v on true
  where p.public_token=p_public_token and p.status in ('active','suspended')
$$;

revoke all on function public.save_my_loyalty_program_draft(text,integer,public.loyalty_reward_type,numeric,text,text,public.loyalty_validation_mode,integer) from public;
revoke all on function public.activate_my_loyalty_program() from public;
revoke all on function public.get_public_loyalty_program(text) from public;
grant execute on function public.save_my_loyalty_program_draft(text,integer,public.loyalty_reward_type,numeric,text,text,public.loyalty_validation_mode,integer) to authenticated;
grant execute on function public.activate_my_loyalty_program() to authenticated;
grant execute on function public.get_public_loyalty_program(text) to anon,authenticated;

notify pgrst, 'reload schema';
