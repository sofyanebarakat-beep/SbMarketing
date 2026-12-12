-- Loyalty growth features:
--  * several rewards on one card (small rewards before the main one),
--  * automatic win-back: inactive "bottom 30 %" customers get a push and double stamps for a few days,
--  * refer a friend: both get a free stamp once the friend has really visited the shop.
-- Every stamp now goes through _loyalty_add_points, which unlocks the rewards it reaches.

-- 1. Columns --------------------------------------------------------------------------------------
alter table public.loyalty_program_versions add column if not exists extra_rewards jsonb not null default '[]'::jsonb;

alter table public.loyalty_programs
  add column if not exists referral_enabled boolean not null default true,
  add column if not exists winback_enabled boolean not null default false,
  add column if not exists winback_days integer not null default 30,
  add column if not exists winback_offer_days integer not null default 7,
  add column if not exists winback_title text not null default 'Double tampon cette semaine',
  add column if not exists winback_body text not null default 'Vous nous manquez ! Revenez cette semaine : chaque visite compte double sur votre carte.';
alter table public.loyalty_programs drop constraint if exists loyalty_programs_winback_check;
alter table public.loyalty_programs add constraint loyalty_programs_winback_check check (
  winback_days between 14 and 180 and winback_offer_days between 1 and 30
  and char_length(winback_title) between 2 and 60 and char_length(winback_body) between 2 and 200);

alter table public.loyalty_memberships
  add column if not exists referral_code text,
  add column if not exists referred_by uuid references public.loyalty_memberships(id) on delete set null,
  add column if not exists referral_rewarded_at timestamptz,
  add column if not exists boost_multiplier integer not null default 1,
  add column if not exists boost_until timestamptz,
  add column if not exists winback_sent_at timestamptz;
update public.loyalty_memberships set referral_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)) where referral_code is null;
alter table public.loyalty_memberships alter column referral_code set default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
alter table public.loyalty_memberships alter column referral_code set not null;
create unique index if not exists loyalty_memberships_referral_code_key on public.loyalty_memberships (referral_code);
alter table public.loyalty_memberships drop constraint if exists loyalty_memberships_boost_check;
alter table public.loyalty_memberships add constraint loyalty_memberships_boost_check check (boost_multiplier between 1 and 3);

alter table public.loyalty_visits add column if not exists points_awarded integer not null default 1;

alter table public.loyalty_point_transactions drop constraint if exists loyalty_point_transactions_transaction_type_check;
alter table public.loyalty_point_transactions add constraint loyalty_point_transactions_transaction_type_check
  check (transaction_type in ('visit','reward_unlock','manual_adjustment','reconciliation','welcome_bonus','referral','push_bonus'));

alter table public.loyalty_push_campaigns drop constraint if exists loyalty_push_campaigns_audience_check;
alter table public.loyalty_push_campaigns add constraint loyalty_push_campaigns_audience_check
  check (audience in ('all','top10','inactive30','near_reward','new30','winback'));

-- 2. Small rewards before the main one: [{"at": 5, "description": "1 café offert"}], at most 3. -----
create or replace function public._loyalty_clean_extra_rewards(p jsonb, p_required integer)
returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('at', at, 'description', description) order by at), '[]'::jsonb)
  from (
    select distinct on (at) at, description from (
      select (e->>'at')::integer as at, left(trim(e->>'description'), 120) as description
      from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) e
      where jsonb_typeof(e) = 'object' and coalesce(e->>'at', '') ~ '^\d{1,2}$' and char_length(trim(coalesce(e->>'description', ''))) >= 2
    ) x where at between 1 and p_required - 1
    order by at
    limit 3
  ) y
$$;

-- 3. One place that adds stamps and unlocks every reward reached. ------------------------------
create or replace function public._loyalty_add_points(p_membership_id uuid, p_points integer, p_visit_id uuid,
  p_type text, p_reason text, p_actor uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_m public.loyalty_memberships; v_version public.loyalty_program_versions;
  v_balance integer; v_unlocked jsonb := '[]'::jsonb; v_reward uuid; v_tier jsonb; i integer;
begin
  if coalesce(p_points, 0) <= 0 then return jsonb_build_object('balance', null, 'rewards', '[]'::jsonb); end if;
  select * into v_m from public.loyalty_memberships where id = p_membership_id for update;
  select v.* into v_version from public.loyalty_program_versions v join public.loyalty_programs p on p.id = v.program_id
    where p.establishment_id = v_m.establishment_id order by v.version_number desc limit 1;
  insert into public.loyalty_point_transactions (membership_id, visit_id, points_delta, transaction_type, reason, performed_by)
  values (v_m.id, p_visit_id, p_points, p_type, p_reason, p_actor);
  v_balance := v_m.points_balance;
  for i in 1..p_points loop
    v_balance := v_balance + 1;
    for v_tier in select e from jsonb_array_elements(coalesce(v_version.extra_rewards, '[]'::jsonb)) e where (e->>'at')::integer = v_balance loop
      insert into public.loyalty_rewards (membership_id, program_version_id, reward_snapshot, is_test)
      values (v_m.id, v_version.id, jsonb_build_object('description', v_tier->>'description', 'type', 'custom', 'tier', 'step', 'at', v_balance), v_m.is_test);
      v_unlocked := v_unlocked || jsonb_build_array(jsonb_build_object('description', v_tier->>'description', 'final', false, 'at', v_balance));
    end loop;
    if v_balance >= v_version.points_required then
      insert into public.loyalty_rewards (membership_id, program_version_id, reward_snapshot, is_test)
      values (v_m.id, v_version.id, jsonb_build_object('description', v_version.reward_description, 'type', v_version.reward_type, 'value', v_version.reward_value), v_m.is_test)
      returning id into v_reward;
      insert into public.loyalty_point_transactions (membership_id, reward_id, points_delta, transaction_type, performed_by)
      values (v_m.id, v_reward, -v_version.points_required, 'reward_unlock', p_actor);
      v_balance := v_balance - v_version.points_required;
      v_unlocked := v_unlocked || jsonb_build_array(jsonb_build_object('description', v_version.reward_description, 'final', true, 'at', v_version.points_required));
    end if;
  end loop;
  update public.loyalty_memberships set points_balance = v_balance where id = v_m.id;
  return jsonb_build_object('balance', v_balance, 'rewards', v_unlocked);
end $$;
revoke all on function public._loyalty_add_points(uuid, integer, uuid, text, text, uuid) from public, anon, authenticated;

-- 4. Refer a friend: both get a stamp once the friend has one approved visit. -------------------
create or replace function public._loyalty_referral_check(p_membership_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_m public.loyalty_memberships; v_ref public.loyalty_memberships; v_friend jsonb; v_given integer;
begin
  select * into v_m from public.loyalty_memberships where id = p_membership_id for update;
  if v_m.referred_by is null or v_m.referral_rewarded_at is not null or v_m.status <> 'active' then return null; end if;
  if not exists (select 1 from public.loyalty_programs where establishment_id = v_m.establishment_id and referral_enabled) then return null; end if;
  if not exists (select 1 from public.loyalty_visits where membership_id = v_m.id and status = 'approved') then return null; end if;
  update public.loyalty_memberships set referral_rewarded_at = now() where id = v_m.id;
  select * into v_ref from public.loyalty_memberships where id = v_m.referred_by for update;
  v_friend := public._loyalty_add_points(v_m.id, 1, null, 'referral', 'Parrainage : tampon de bienvenue', null);
  -- The person who shared gets at most 10 referral stamps per 30 days.
  if v_ref.id is not null and v_ref.status = 'active' and v_ref.establishment_id = v_m.establishment_id then
    select count(*) into v_given from public.loyalty_point_transactions
      where membership_id = v_ref.id and transaction_type = 'referral' and created_at > now() - interval '30 days';
    if v_given < 10 then
      perform public._loyalty_add_points(v_ref.id, 1, null, 'referral', left('Parrainage : ' || coalesce(v_m.first_name, 'un ami'), 120), null);
    end if;
  end if;
  insert into public.loyalty_audit_logs (establishment_id, event_type, entity_reference, metadata)
  values (v_m.establishment_id, 'referral_rewarded', v_m.id::text, jsonb_build_object('referrer', v_m.referred_by));
  return jsonb_build_object('referral_rewarded', true, 'rewards', coalesce(v_friend->'rewards', '[]'::jsonb));
end $$;
revoke all on function public._loyalty_referral_check(uuid) from public, anon, authenticated;

-- 5. Visits: double stamps during a win-back offer, rewards through _loyalty_add_points. ---------
create or replace function public._loyalty_record_visit(p_program_id uuid, p_membership_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_program public.loyalty_programs; v_member public.loyalty_memberships;
  v_date date := (now() at time zone 'Europe/Paris')::date; v_status public.loyalty_visit_status;
  v_visit uuid; v_scans integer; v_points integer; v_add jsonb; v_ref jsonb; v_rewards jsonb := '[]'::jsonb;
begin
  select * into v_program from public.loyalty_programs where id = p_program_id;
  select * into v_member from public.loyalty_memberships where id = p_membership_id for update;
  if v_member.status <> 'active' then return jsonb_build_object('result', 'membership_inactive'); end if;
  v_status := case when v_program.validation_mode = 'automatic' then 'approved' else 'pending' end;
  v_points := case when v_member.boost_until > now() then greatest(v_member.boost_multiplier, 1) else 1 end;
  begin
    insert into public.loyalty_visits (establishment_id, customer_id, membership_id, local_visit_date, validation_method, status, approved_at, points_awarded)
    values (v_member.establishment_id, v_member.customer_id, v_member.id, v_date, v_program.validation_mode, v_status, case when v_status = 'approved' then now() end, v_points)
    returning id into v_visit;
  exception when unique_violation then
    -- Today's scans: the counted visit, the repeats already recorded, and this one.
    select count(*) + 2 into v_scans from public.loyalty_audit_logs where entity_reference = v_member.id::text
      and event_type = 'duplicate_scan_blocked' and metadata->>'local_visit_date' = v_date::text;
    if v_scans > v_program.max_scans_per_day then
      if not exists (select 1 from public.loyalty_audit_logs where entity_reference = v_member.id::text
          and event_type = 'scan_limit_reached' and metadata->>'local_visit_date' = v_date::text) then
        insert into public.loyalty_audit_logs (establishment_id, event_type, entity_reference, metadata)
        values (v_member.establishment_id, 'scan_limit_reached', v_member.id::text, jsonb_build_object('local_visit_date', v_date, 'limit', v_program.max_scans_per_day));
      end if;
      return jsonb_build_object('result', 'scan_limit', 'duplicate_blocked', true);
    end if;
    insert into public.loyalty_audit_logs (establishment_id, event_type, entity_reference, metadata)
    values (v_member.establishment_id, 'duplicate_scan_blocked', v_member.id::text, jsonb_build_object('local_visit_date', v_date, 'blocked_at', now()));
    return jsonb_build_object('result', 'already_today', 'duplicate_blocked', true);
  end;
  if v_status = 'approved' then
    update public.loyalty_memberships set last_visit_at = now() where id = v_member.id;
    v_add := public._loyalty_add_points(v_member.id, v_points, v_visit, 'visit', case when v_points > 1 then 'Double tampon' end, null);
    v_rewards := coalesce(v_add->'rewards', '[]'::jsonb);
    v_ref := public._loyalty_referral_check(v_member.id);
    if v_ref is not null then v_rewards := v_rewards || coalesce(v_ref->'rewards', '[]'::jsonb); end if;
  end if;
  return jsonb_build_object('result', v_status, 'reward_unlocked', jsonb_array_length(v_rewards) > 0, 'rewards', v_rewards,
    'points', v_points, 'referral_bonus', v_ref is not null, 'duplicate_blocked', false);
end $$;

create or replace function public.merchant_review_visit(p_visit_id uuid, p_approve boolean, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_visit public.loyalty_visits; v_add jsonb; v_ref jsonb; v_rewards jsonb := '[]'::jsonb;
begin
  if v_user is null then raise exception 'merchant_auth_required'; end if;
  select * into v_visit from public.loyalty_visits where id = p_visit_id and establishment_id = v_user for update;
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

-- The welcome bonus also goes through _loyalty_add_points, so it reaches small rewards too.
do $$
declare v_def text := pg_get_functiondef('public.public_enroll_loyalty'::regproc); v_new text;
begin
  v_new := replace(v_def,
    E'    update public.loyalty_memberships set points_balance = points_balance + v_bonus where id = v_member.id;\n    insert into public.loyalty_point_transactions(membership_id, points_delta, transaction_type, reason)\n    values (v_member.id, v_bonus, ''welcome_bonus'', ''Bonus de bienvenue'');',
    E'    perform public._loyalty_add_points(v_member.id, v_bonus, null, ''welcome_bonus'', ''Bonus de bienvenue'', null);');
  if v_new = v_def then raise exception 'public_enroll_loyalty bonus block not found'; end if;
  execute v_new;
end $$;

-- 6. Customer card data: small rewards, referral link, double-stamp offer. -----------------------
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
      and (select count(*) from public.loyalty_visits x where x.membership_id=m.id and x.status='approved' and not x.is_test)>=coalesce(s.review_after_visits,3)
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
  join lateral(select * from public.loyalty_program_versions x where x.program_id=p.id order by x.version_number desc limit 1)v on true
  where m.id=p_membership_id
$$;

create or replace function public.get_public_loyalty_program(p_public_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('public_token',p.public_token,'status',p.status,'name',p.name,
    'business_name',b.business_name,'logo_url',b.image_url,'city',b.city,
    'card_logo_url',b.logo_url,'primary_color',p.primary_color,'card_design',p.card_design,
    'location_required',p.location_required and b.latitude is not null and b.longitude is not null,
    'welcome_bonus_points',p.welcome_bonus_points,
    'points_required',v.points_required,'reward_type',v.reward_type,
    'reward_value',v.reward_value,'reward_description',v.reward_description,'terms',v.terms,
    'extra_rewards',v.extra_rewards,'referral_enabled',p.referral_enabled)
  from public.loyalty_programs p join public.butcher_profiles b on b.id=p.establishment_id
  join lateral (select * from public.loyalty_program_versions x where x.program_id=p.id order by x.version_number desc limit 1) v on true
  where p.public_token=p_public_token and p.status in ('active','suspended')
$$;

-- The first name of the person who shared the link, shown on the sign-up form.
create or replace function public.public_loyalty_referrer(p_public_token text, p_ref text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('first_name', m.first_name)
  from public.loyalty_programs p
  join public.loyalty_memberships m on m.establishment_id = p.establishment_id and m.referral_code = upper(trim(p_ref)) and m.status = 'active' and not m.is_test
  where p.public_token = p_public_token and p.status = 'active' and p.referral_enabled
$$;
grant execute on function public.public_loyalty_referrer(text, text) to anon, authenticated;

-- Called right after sign-up with the code from the link.
create or replace function public.public_loyalty_set_referrer(p_public_token text, p_member_token text, p_ref text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_program public.loyalty_programs; v_m public.loyalty_memberships; v_ref public.loyalty_memberships; v_out jsonb;
begin
  select * into v_program from public.loyalty_programs where public_token = p_public_token and status = 'active';
  if v_program.id is null or not v_program.referral_enabled then return jsonb_build_object('error', 'referral_unavailable'); end if;
  select * into v_m from public.loyalty_memberships where establishment_id = v_program.establishment_id and member_token = p_member_token for update;
  if v_m.id is null then return jsonb_build_object('error', 'member_not_found'); end if;
  if v_m.referred_by is not null then return jsonb_build_object('error', 'already_referred'); end if;
  if v_m.enrolled_at < now() - interval '1 day' then return jsonb_build_object('error', 'too_late'); end if;
  select * into v_ref from public.loyalty_memberships
    where establishment_id = v_program.establishment_id and referral_code = upper(trim(p_ref)) and status = 'active' and not is_test;
  if v_ref.id is null or v_ref.id = v_m.id or v_ref.enrolled_at >= v_m.enrolled_at then return jsonb_build_object('error', 'invalid_code'); end if;
  update public.loyalty_memberships set referred_by = v_ref.id where id = v_m.id;
  insert into public.loyalty_audit_logs (establishment_id, event_type, entity_reference, metadata)
  values (v_program.establishment_id, 'referral_linked', v_m.id::text, jsonb_build_object('referrer', v_ref.id));
  v_out := public._loyalty_referral_check(v_m.id);
  return public._loyalty_card_json(v_m.id) || jsonb_build_object('referral_rewarded', v_out is not null, 'referrer_name', v_ref.first_name);
end $$;
grant execute on function public.public_loyalty_set_referrer(text, text, text) to anon, authenticated;

-- 7. The shop saves small rewards and the referral switch with the card. -------------------------
drop function if exists public.merchant_save_loyalty_card(text, integer, public.loyalty_reward_type, numeric, text, text, text, text, jsonb);
create or replace function public.merchant_save_loyalty_card(
  p_name text, p_points_required integer, p_reward_type public.loyalty_reward_type, p_reward_value numeric,
  p_reward_description text, p_terms text, p_primary_color text, p_logo_url text,
  p_design jsonb default '{}'::jsonb, p_extra_rewards jsonb default '[]'::jsonb, p_referral_enabled boolean default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid(); v_program public.loyalty_programs; v_last public.loyalty_program_versions;
  v_terms text := nullif(trim(p_terms), ''); v_color text := nullif(trim(p_primary_color), '');
  v_design jsonb; v_extra jsonb; v_new_version boolean := false;
begin
  if v_user is null or not exists (select 1 from public.butcher_profiles where id = v_user) then
    raise exception 'merchant_auth_required' using errcode = '42501';
  end if;
  if p_points_required is null or p_points_required not between 3 and 20 then raise exception 'invalid_points_required'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 120 then raise exception 'invalid_name'; end if;
  if v_color is not null and v_color !~ '^#[0-9a-fA-F]{6}$' then raise exception 'invalid_color'; end if;
  if p_logo_url is not null and p_logo_url !~ '^https://' then raise exception 'invalid_logo_url'; end if;
  v_extra := public._loyalty_clean_extra_rewards(p_extra_rewards, p_points_required);

  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) into v_design
  from jsonb_each(public._loyalty_clean_design(p_design)) e(k, v)
  where k in ('stamp_icon', 'reward_icon', 'accent_color', 'background', 'gradient_to');

  insert into public.loyalty_programs (establishment_id, name, status, primary_color, card_design, referral_enabled)
  values (v_user, trim(p_name), 'configuring', v_color, v_design, coalesce(p_referral_enabled, true))
  on conflict (establishment_id) do update set
    name = excluded.name, primary_color = excluded.primary_color,
    card_design = public._loyalty_clean_design(
      (coalesce(loyalty_programs.card_design, '{}'::jsonb) - 'stamp_icon' - 'reward_icon' - 'accent_color' - 'background' - 'gradient_to') || v_design),
    referral_enabled = coalesce(p_referral_enabled, loyalty_programs.referral_enabled),
    status = case when loyalty_programs.status = 'not_activated' then 'configuring' else loyalty_programs.status end,
    updated_at = now()
  returning * into v_program;

  select * into v_last from public.loyalty_program_versions where program_id = v_program.id order by version_number desc limit 1;
  if v_last.id is null or (v_last.points_required, v_last.reward_type, v_last.reward_value, v_last.reward_description, v_last.terms, v_last.extra_rewards)
     is distinct from (p_points_required, p_reward_type, p_reward_value::numeric(10,2), trim(p_reward_description), v_terms, v_extra) then
    insert into public.loyalty_program_versions (program_id, version_number, points_required, reward_type, reward_value, reward_description, terms, effective_from, extra_rewards)
    values (v_program.id, coalesce(v_last.version_number, 0) + 1, p_points_required, p_reward_type, p_reward_value, trim(p_reward_description), v_terms, now(), v_extra);
    v_new_version := true;
  end if;

  update public.butcher_profiles set logo_url = p_logo_url where id = v_user and logo_url is distinct from p_logo_url;
  insert into public.loyalty_audit_logs (establishment_id, actor_id, event_type, entity_reference, metadata)
  values (v_user, v_user, 'merchant_card_saved', v_program.id::text,
    jsonb_build_object('status', v_program.status, 'new_version', v_new_version, 'points_required', p_points_required, 'extra_rewards', jsonb_array_length(v_extra)));
  return jsonb_build_object('id', v_program.id, 'status', v_program.status, 'public_token', v_program.public_token, 'new_version', v_new_version);
end $$;
revoke all on function public.merchant_save_loyalty_card(text, integer, public.loyalty_reward_type, numeric, text, text, text, text, jsonb, jsonb, boolean) from public, anon;
grant execute on function public.merchant_save_loyalty_card(text, integer, public.loyalty_reward_type, numeric, text, text, text, text, jsonb, jsonb, boolean) to authenticated;

-- The super admin save keeps the shop's small rewards.
do $$
declare v_def text := pg_get_functiondef('public.admin_save_loyalty_card'::regproc); v_new text;
begin
  v_new := replace(v_def,
    'insert into public.loyalty_program_versions(program_id,version_number,points_required,reward_type,reward_value,reward_description,terms,effective_from)
    values(v_program.id,coalesce(v_last.version_number,0)+1,p_points_required,p_reward_type,p_reward_value,trim(p_reward_description),v_terms,now());',
    'insert into public.loyalty_program_versions(program_id,version_number,points_required,reward_type,reward_value,reward_description,terms,effective_from,extra_rewards)
    values(v_program.id,coalesce(v_last.version_number,0)+1,p_points_required,p_reward_type,p_reward_value,trim(p_reward_description),v_terms,now(),
      public._loyalty_clean_extra_rewards(coalesce(v_last.extra_rewards,''[]''::jsonb),p_points_required));');
  if v_new = v_def then raise exception 'admin_save_loyalty_card insert not found'; end if;
  execute v_new;
end $$;

-- 8. Automatic win-back. -------------------------------------------------------------------------
-- Bottom 30 % of customers (same ranking as the dashboard) who have not come for winback_days days.
create or replace function public._loyalty_winback_candidates(p_establishment_id uuid)
returns table(membership_id uuid) language sql stable security definer set search_path = public as $$
  with p as (select * from public.loyalty_programs where establishment_id = p_establishment_id),
  m as (
    select m.id, m.enrolled_at, m.last_visit_at, m.winback_sent_at, m.status,
      (select count(*) from public.loyalty_visits v where v.membership_id = m.id and v.status = 'approved') as visits
    from public.loyalty_memberships m
    where m.establishment_id = p_establishment_id and not m.is_test and m.status = 'active'
  ), ranked as (
    select m.*, row_number() over (order by m.visits desc, m.last_visit_at desc nulls last, m.enrolled_at) as rk, count(*) over () as total from m
  )
  select r.id from ranked r, p
  where r.total > 2 and r.rk > r.total - round(r.total * 0.3)
    and coalesce(r.last_visit_at, r.enrolled_at) < now() - make_interval(days => p.winback_days)
    and (r.winback_sent_at is null or r.winback_sent_at < now() - make_interval(days => p.winback_days * 2))
$$;
revoke all on function public._loyalty_winback_candidates(uuid) from public, anon, authenticated;

create or replace function public._loyalty_winback_for_shop(p_establishment_id uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare v_p public.loyalty_programs; v_count integer;
begin
  select * into v_p from public.loyalty_programs where establishment_id = p_establishment_id;
  if v_p.id is null or v_p.status <> 'active' or not v_p.winback_enabled then return 0; end if;
  -- At most one win-back per shop and per day.
  if exists (select 1 from public.loyalty_push_campaigns where establishment_id = p_establishment_id and audience = 'winback' and created_at > now() - interval '20 hours') then return 0; end if;
  update public.loyalty_memberships set boost_multiplier = 2, boost_until = now() + make_interval(days => v_p.winback_offer_days), winback_sent_at = now()
    where id in (select membership_id from public._loyalty_winback_candidates(p_establishment_id));
  get diagnostics v_count = row_count;
  if v_count = 0 then return 0; end if;
  insert into public.loyalty_push_campaigns (establishment_id, title, body, audience, send_at)
  values (p_establishment_id, v_p.winback_title, v_p.winback_body, 'winback', now());
  insert into public.loyalty_audit_logs (establishment_id, event_type, entity_reference, metadata)
  values (p_establishment_id, 'winback_sent', v_p.id::text, jsonb_build_object('customers', v_count, 'days', v_p.winback_offer_days));
  return v_count;
end $$;
revoke all on function public._loyalty_winback_for_shop(uuid) from public, anon, authenticated;

create or replace function public._loyalty_winback_run()
returns integer language plpgsql security definer set search_path = public as $$
declare r record; v_total integer := 0;
begin
  for r in select establishment_id from public.loyalty_programs where status = 'active' and winback_enabled loop
    v_total := v_total + public._loyalty_winback_for_shop(r.establishment_id);
  end loop;
  return v_total;
end $$;
revoke all on function public._loyalty_winback_run() from public, anon, authenticated;

-- The win-back push goes to the customers who just received the offer.
create or replace function public._loyalty_push_audience(p_establishment_id uuid, p_audience text)
returns table(membership_id uuid) language sql stable security definer set search_path = public as $$
  with m as (
    select m.id, m.enrolled_at, m.last_visit_at, m.points_balance, m.winback_sent_at, m.boost_until,
      (select count(*) from public.loyalty_visits v where v.membership_id = m.id and v.status = 'approved') as visits
    from public.loyalty_memberships m
    where m.establishment_id = p_establishment_id and m.status = 'active'
  ), req as (
    select coalesce((select v.points_required from public.loyalty_programs p
      join lateral (select x.points_required from public.loyalty_program_versions x where x.program_id = p.id order by x.version_number desc limit 1) v on true
      where p.establishment_id = p_establishment_id limit 1), 10) as n
  ), ranked as (
    select m.*, row_number() over (order by m.visits desc, m.last_visit_at desc nulls last) as rk, count(*) over () as total from m
  )
  select id from ranked where
    p_audience = 'all'
    or (p_audience = 'top10' and visits > 0 and rk <= greatest(1, ceil(total * 0.1)))
    or (p_audience = 'inactive30' and coalesce(last_visit_at, enrolled_at) < now() - interval '30 days')
    or (p_audience = 'near_reward' and points_balance > 0 and points_balance >= (select n from req) - 2)
    or (p_audience = 'new30' and enrolled_at >= now() - interval '30 days')
    or (p_audience = 'winback' and winback_sent_at > now() - interval '20 hours' and boost_until > now())
$$;
revoke all on function public._loyalty_push_audience(uuid, text) from public, anon, authenticated;

-- Win-back campaigns do not count in the shop's 3 manual sends per day.
do $$
declare v_def text := pg_get_functiondef('public.merchant_push_create'::regproc); v_new text;
begin
  v_new := replace(v_def, 'status <> ''cancelled'' and created_at', 'status <> ''cancelled'' and audience <> ''winback'' and created_at');
  if v_new = v_def then raise exception 'merchant_push_create limit not found'; end if;
  execute v_new;
end $$;

-- Shop dashboard: settings and results.
create or replace function public.merchant_winback_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_shop uuid := auth.uid(); v_p public.loyalty_programs;
begin
  select * into v_p from public.loyalty_programs where establishment_id = v_shop;
  if v_shop is null or v_p.id is null then return jsonb_build_object('error', 'no_program'); end if;
  return jsonb_build_object(
    'enabled', v_p.winback_enabled, 'days', v_p.winback_days, 'offer_days', v_p.winback_offer_days,
    'title', v_p.winback_title, 'body', v_p.winback_body,
    'eligible', (select count(*) from public._loyalty_winback_candidates(v_shop)),
    'sent_90d', (select count(*) from public.loyalty_memberships where establishment_id = v_shop and winback_sent_at > now() - interval '90 days'),
    'returned_90d', (select count(*) from public.loyalty_memberships where establishment_id = v_shop and winback_sent_at > now() - interval '90 days' and last_visit_at > winback_sent_at),
    'active_offers', (select count(*) from public.loyalty_memberships where establishment_id = v_shop and boost_until > now()),
    'last_sent', (select max(created_at) from public.loyalty_push_campaigns where establishment_id = v_shop and audience = 'winback'));
end $$;
grant execute on function public.merchant_winback_overview() to authenticated;

create or replace function public.merchant_winback_save(p_enabled boolean, p_days integer, p_offer_days integer, p_title text, p_body text, p_run_now boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_shop uuid := auth.uid(); v_sent integer := 0;
begin
  if v_shop is null or not exists (select 1 from public.loyalty_programs where establishment_id = v_shop) then return jsonb_build_object('error', 'no_program'); end if;
  if p_days not between 14 and 180 or p_offer_days not between 1 and 30 then return jsonb_build_object('error', 'invalid_days'); end if;
  if char_length(trim(coalesce(p_title, ''))) not between 2 and 60 or char_length(trim(coalesce(p_body, ''))) not between 2 and 200 then
    return jsonb_build_object('error', 'invalid_text');
  end if;
  update public.loyalty_programs set winback_enabled = p_enabled, winback_days = p_days, winback_offer_days = p_offer_days,
    winback_title = trim(p_title), winback_body = trim(p_body), updated_at = now() where establishment_id = v_shop;
  if p_enabled and p_run_now then v_sent := public._loyalty_winback_for_shop(v_shop); end if;
  return public.merchant_winback_overview() || jsonb_build_object('sent_now', v_sent);
end $$;
grant execute on function public.merchant_winback_save(boolean, integer, integer, text, text, boolean) to authenticated;

-- Every day at 10:00 (Paris, winter time).
select cron.unschedule('loyalty-winback-daily') where exists (select 1 from cron.job where jobname = 'loyalty-winback-daily');
select cron.schedule('loyalty-winback-daily', '0 9 * * *', 'select public._loyalty_winback_run()');
