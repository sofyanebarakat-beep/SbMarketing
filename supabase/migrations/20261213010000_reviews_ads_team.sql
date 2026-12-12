-- All-in-One Expansion:
-- 1. Google Reviews & Reputation metrics (google_reviews feature)
-- 2. Google Ads / Meta Ads performance tracking (ads feature)
-- 3. Team / Staff Management with restricted loyalty-only permissions (team feature)

alter table public.client_feature_access
  add column if not exists google_reviews boolean not null default false,
  add column if not exists ads boolean not null default false,
  add column if not exists team boolean not null default false;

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
    else false
  end;
$$;

-- ============================================================================
-- 1. GOOGLE REVIEWS & REPUTATION METRICS
-- ============================================================================
create table if not exists public.client_google_reviews_metrics (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.butcher_profiles(id) on delete cascade,
  report_month date not null,
  rating numeric(2,1) not null default 0 check (rating >= 0 and rating <= 5),
  total_reviews integer not null default 0 check (total_reviews >= 0),
  new_reviews_month integer not null default 0 check (new_reviews_month >= 0),
  response_rate integer not null default 0 check (response_rate >= 0 and response_rate <= 100),
  notes text,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  unique (client_id, report_month)
);

alter table public.client_google_reviews_metrics enable row level security;

drop policy if exists "google_reviews_client_select" on public.client_google_reviews_metrics;
create policy "google_reviews_client_select"
  on public.client_google_reviews_metrics
  for select
  to authenticated
  using (
    client_id = auth.uid()
    and public.client_has_feature(auth.uid(), 'google_reviews')
  );

drop policy if exists "google_reviews_admin_all" on public.client_google_reviews_metrics;
create policy "google_reviews_admin_all"
  on public.client_google_reviews_metrics
  for all
  to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

-- ============================================================================
-- 2. PUBLICITÉ (GOOGLE ADS / META ADS)
-- ============================================================================
create table if not exists public.client_ads_entries (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.butcher_profiles(id) on delete cascade,
  entry_date date not null,
  platform text not null default 'google_ads' check (platform in ('google_ads', 'meta_ads')),
  campaign_name text not null check (char_length(trim(campaign_name)) between 1 and 160),
  campaign_status text not null default 'active' check (campaign_status in ('active', 'paused', 'completed')),
  spend_eur numeric(10,2) not null default 0 check (spend_eur >= 0),
  clicks integer not null default 0 check (clicks >= 0),
  impressions integer not null default 0 check (impressions >= 0),
  leads integer not null default 0 check (leads >= 0),
  notes text,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  unique (client_id, entry_date, platform, campaign_name)
);

create index if not exists idx_client_ads_entries_client_date
  on public.client_ads_entries (client_id, entry_date desc);

alter table public.client_ads_entries enable row level security;

drop policy if exists "ads_entries_client_select" on public.client_ads_entries;
create policy "ads_entries_client_select"
  on public.client_ads_entries
  for select
  to authenticated
  using (
    client_id = auth.uid()
    and public.client_has_feature(auth.uid(), 'ads')
  );

drop policy if exists "ads_entries_admin_all" on public.client_ads_entries;
create policy "ads_entries_admin_all"
  on public.client_ads_entries
  for all
  to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

-- ============================================================================
-- 3. GESTION D'ÉQUIPE (STAFF / EMPLOYÉS)
-- ============================================================================
create table if not exists public.client_staff_members (
  id uuid primary key default gen_random_uuid(),
  owner_client_id uuid not null references public.butcher_profiles(id) on delete cascade,
  staff_user_id uuid unique,
  email text not null,
  full_name text not null check (char_length(trim(full_name)) between 1 and 120),
  role text not null default 'cashier' check (role in ('cashier', 'manager')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_client_id, email)
);

create index if not exists idx_client_staff_owner
  on public.client_staff_members (owner_client_id, created_at desc);

alter table public.client_staff_members enable row level security;

drop policy if exists "staff_owner_all" on public.client_staff_members;
create policy "staff_owner_all"
  on public.client_staff_members
  for all
  to authenticated
  using (
    owner_client_id = auth.uid()
    and public.client_has_feature(auth.uid(), 'team')
  )
  with check (
    owner_client_id = auth.uid()
    and public.client_has_feature(auth.uid(), 'team')
  );

drop policy if exists "staff_self_select" on public.client_staff_members;
create policy "staff_self_select"
  on public.client_staff_members
  for select
  to authenticated
  using (staff_user_id = auth.uid());

drop policy if exists "staff_admin_all" on public.client_staff_members;
create policy "staff_admin_all"
  on public.client_staff_members
  for all
  to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

-- Helper functions so active staff can operate ONLY their owner's loyalty scans & rewards
create or replace function public.effective_establishment_id(p_user_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select owner_client_id from public.client_staff_members where staff_user_id = p_user_id and status = 'active' limit 1),
    p_user_id
  );
$$;

create or replace function public.is_active_staff_of(p_owner_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.client_staff_members
    where staff_user_id = auth.uid()
      and owner_client_id = p_owner_id
      and status = 'active'
  );
$$;

-- Allow active staff to read ONLY loyalty operational tables of their shop (never Analytics, Ads, Credits, SEO, Social, Billing)
drop policy if exists "staff_select_butcher_profile" on public.butcher_profiles;
create policy "staff_select_butcher_profile"
  on public.butcher_profiles for select to authenticated
  using (public.is_active_staff_of(id));

drop policy if exists "staff_select_loyalty_programs" on public.loyalty_programs;
create policy "staff_select_loyalty_programs"
  on public.loyalty_programs for select to authenticated
  using (public.is_active_staff_of(establishment_id));

drop policy if exists "staff_select_loyalty_versions" on public.loyalty_program_versions;
create policy "staff_select_loyalty_versions"
  on public.loyalty_program_versions for select to authenticated
  using (exists (
    select 1 from public.loyalty_programs p
    where p.id = program_id and public.is_active_staff_of(p.establishment_id)
  ));

drop policy if exists "staff_select_loyalty_memberships" on public.loyalty_memberships;
create policy "staff_select_loyalty_memberships"
  on public.loyalty_memberships for select to authenticated
  using (public.is_active_staff_of(establishment_id));

drop policy if exists "staff_select_loyalty_visits" on public.loyalty_visits;
create policy "staff_select_loyalty_visits"
  on public.loyalty_visits for select to authenticated
  using (public.is_active_staff_of(establishment_id));

drop policy if exists "staff_select_loyalty_rewards" on public.loyalty_rewards;
create policy "staff_select_loyalty_rewards"
  on public.loyalty_rewards for select to authenticated
  using (exists (
    select 1 from public.loyalty_memberships m
    where m.id = membership_id and public.is_active_staff_of(m.establishment_id)
  ));

-- Upgrade merchant_review_visit and merchant_redeem_reward so active staff can validate scans & redeem rewards
create or replace function public.merchant_review_visit(p_visit_id uuid, p_approve boolean, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_est uuid := public.effective_establishment_id(auth.uid());
  v_visit public.loyalty_visits;
  v_add jsonb;
  v_ref jsonb;
  v_rewards jsonb := '[]'::jsonb;
begin
  if v_user is null then raise exception 'merchant_auth_required'; end if;
  select * into v_visit from public.loyalty_visits where id = p_visit_id and establishment_id = v_est for update;
  if v_visit.id is null then raise exception 'visit_not_found'; end if;
  if v_visit.status <> 'pending' then raise exception 'visit_already_reviewed'; end if;
  if not p_approve then
    update public.loyalty_visits set status = 'rejected', rejection_reason = nullif(trim(coalesce(p_reason, '')), ''), approved_by = v_user where id = v_visit.id;
    return jsonb_build_object('status', 'rejected');
  end if;
  update public.loyalty_visits set status = 'approved', approved_at = now(), approved_by = v_user where id = v_visit.id;
  update public.loyalty_memberships set last_visit_at = now() where id = v_visit.membership_id;
  v_add := public._loyalty_add_points(v_visit.membership_id, greatest(v_visit.points_awarded, 1), v_visit.id, 'visit',
    case when v_visit.points_awarded > 1 then 'Double tampon' end, v_user);
  v_rewards := coalesce(v_add->'rewards', '[]'::jsonb);
  v_ref := public._loyalty_referral_check(v_visit.membership_id);
  return jsonb_build_object('status', 'approved', 'reward_unlocked', jsonb_array_length(v_rewards) > 0, 'rewards', v_rewards, 'points', v_visit.points_awarded);
end $$;

create or replace function public.merchant_redeem_reward(p_reward_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_est uuid := public.effective_establishment_id(auth.uid());
  v_reward public.loyalty_rewards;
begin
  if v_user is null then raise exception 'merchant_auth_required'; end if;
  select r.* into v_reward from public.loyalty_rewards r join public.loyalty_memberships m on m.id = r.membership_id
    where r.id = p_reward_id and m.establishment_id = v_est for update of r;
  if v_reward.id is null then raise exception 'reward_not_found'; end if;
  if v_reward.status <> 'available' then raise exception 'reward_not_available'; end if;
  update public.loyalty_rewards set status = 'redeemed', redeemed_at = now(), redeemed_by = v_user where id = v_reward.id;
  insert into public.loyalty_audit_logs (establishment_id, actor_id, event_type, entity_reference)
  values (v_est, v_user, 'reward_redeemed', v_reward.id::text);
  return jsonb_build_object('status', 'redeemed');
end $$;

-- Also trigger Google Review prompt on customer card when a reward is unlocked OR approved visits >= review_after_visits
create or replace function public._loyalty_card_json(p_membership_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'first_name',m.first_name,'points_balance',m.points_balance,'last_visit_at',m.last_visit_at,
    'business_name',b.business_name,'city',b.city,'address',b.address,'postal_code',b.postal_code,
    'logo_url',b.image_url,'public_token',p.public_token,'validation_mode',p.validation_mode,
    'points_required',v.points_required,'reward_description',v.reward_description,'terms',v.terms,
    'extra_rewards',v.extra_rewards,
    'approved_visits',(select count(*) from public.loyalty_visits x where x.membership_id=m.id and x.status='approved' and not x.is_test),
    'google_review_url',case when coalesce(s.google_review_enabled,false) and b.google_review_url is not null
      and (
        (select count(*) from public.loyalty_visits x where x.membership_id=m.id and x.status='approved' and not x.is_test)>=coalesce(s.review_after_visits,2)
        or exists(select 1 from public.loyalty_rewards r where r.membership_id=m.id and not r.is_test)
      )
      then b.google_review_url end,
    'available_rewards',(select count(*) from public.loyalty_rewards r where r.membership_id=m.id and r.status='available' and not r.is_test),
    'available_list',coalesce((select jsonb_agg(r.reward_snapshot->>'description' order by r.unlocked_at) from public.loyalty_rewards r
      where r.membership_id=m.id and r.status='available' and not r.is_test),'[]'::jsonb),
    'visited_today',exists(select 1 from public.loyalty_visits x where x.membership_id=m.id
      and x.local_visit_date=(now() at time zone 'Europe/Paris')::date and x.status in ('approved','pending')),
    'recent_visits',coalesce((select jsonb_agg(jsonb_build_object('date',r.local_visit_date,'status',r.status,'points',r.points_awarded) order by r.requested_at desc)
      from (select x.local_visit_date,x.status,x.requested_at,x.points_awarded from public.loyalty_visits x
            where x.membership_id=m.id and not x.is_test and x.status in ('approved','pending')
            order by x.requested_at desc limit 5) r),'[]'::jsonb),
    'referral_enabled',p.referral_enabled,
    'referral_code',case when p.referral_enabled then m.referral_code end,
    'referrals_rewarded',(select count(*) from public.loyalty_memberships f where f.referred_by=m.id and f.referral_rewarded_at is not null),
    'referral_pending',m.referred_by is not null and m.referral_rewarded_at is null,
    'boost_until',case when m.boost_until>now() then m.boost_until end,
    'boost_multiplier',case when m.boost_until>now() then m.boost_multiplier else 1 end)
  from public.loyalty_memberships m
  join public.loyalty_programs p on p.establishment_id=m.establishment_id
  join public.butcher_profiles b on b.id=m.establishment_id
  left join public.loyalty_automation_settings s on s.establishment_id=m.establishment_id
  join lateral (select * from public.loyalty_program_versions x where x.program_id=p.id order by x.version_number desc limit 1) v on true
  where m.id=p_membership_id;
$$;

grant select, insert, update, delete on public.client_google_reviews_metrics to authenticated;
grant select, insert, update, delete on public.client_ads_entries to authenticated;
grant select, insert, update, delete on public.client_staff_members to authenticated;
grant execute on function public.effective_establishment_id(uuid) to authenticated;
grant execute on function public.is_active_staff_of(uuid) to authenticated;
