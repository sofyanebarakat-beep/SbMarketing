-- Merchant views for the loyalty card: clients, visits (scans) and rewards.
-- Everything is scoped to the signed-in butcher (auth.uid() = establishment). Safe to run more than once.

create or replace function public.get_my_loyalty_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_program public.loyalty_programs; v_version public.loyalty_program_versions;
begin
  if v_user is null then raise exception 'merchant_auth_required'; end if;
  select * into v_program from public.loyalty_programs where establishment_id = v_user;
  if v_program.id is null then return jsonb_build_object('programme', null); end if;
  select * into v_version from public.loyalty_program_versions where program_id = v_program.id order by version_number desc limit 1;

  return jsonb_build_object(
    'programme', jsonb_build_object('status', v_program.status, 'public_token', v_program.public_token,
       'validation_mode', v_program.validation_mode, 'activated_at', v_program.activated_at,
       'points_required', v_version.points_required, 'reward_description', v_version.reward_description),
    'stats', jsonb_build_object(
       'members', (select count(*) from public.loyalty_memberships m where m.establishment_id = v_user and not m.is_test and m.status <> 'deleted'),
       'new_members_7d', (select count(*) from public.loyalty_memberships m where m.establishment_id = v_user and not m.is_test and m.enrolled_at > now() - interval '7 days'),
       'visits_today', (select count(*) from public.loyalty_visits x where x.establishment_id = v_user and not x.is_test and x.status = 'approved' and x.local_visit_date = (now() at time zone 'Europe/Paris')::date),
       'visits_7d', (select count(*) from public.loyalty_visits x where x.establishment_id = v_user and not x.is_test and x.status = 'approved' and x.requested_at > now() - interval '7 days'),
       'visits_30d', (select count(*) from public.loyalty_visits x where x.establishment_id = v_user and not x.is_test and x.status = 'approved' and x.requested_at > now() - interval '30 days'),
       'pending_visits', (select count(*) from public.loyalty_visits x where x.establishment_id = v_user and not x.is_test and x.status = 'pending'),
       'points_total', (select coalesce(sum(t.points_delta), 0) from public.loyalty_point_transactions t join public.loyalty_memberships m on m.id = t.membership_id where m.establishment_id = v_user and not m.is_test and t.transaction_type = 'visit'),
       'rewards_available', (select count(*) from public.loyalty_rewards r join public.loyalty_memberships m on m.id = r.membership_id where m.establishment_id = v_user and not r.is_test and r.status = 'available'),
       'rewards_redeemed', (select count(*) from public.loyalty_rewards r join public.loyalty_memberships m on m.id = r.membership_id where m.establishment_id = v_user and not r.is_test and r.status = 'redeemed')),
    'members', coalesce((select jsonb_agg(row_to_json(z) order by z.enrolled_at desc) from (
       select m.id, m.first_name, m.last_name, m.email, m.phone, m.points_balance, m.enrolled_at, m.last_visit_at, m.status,
              m.welcome_email_sent_at,
              (select count(*) from public.loyalty_visits x where x.membership_id = m.id and x.status = 'approved') as visits_count,
              (select count(*) from public.loyalty_rewards r where r.membership_id = m.id and r.status = 'available') as rewards_available,
              (select count(*) from public.loyalty_rewards r where r.membership_id = m.id and r.status = 'redeemed') as rewards_redeemed,
              coalesce((select c.consent_status from public.loyalty_consents c where c.membership_id = m.id and c.consent_type = 'email_marketing' order by c.recorded_at desc limit 1), false) as email_marketing,
              coalesce((select c.consent_status from public.loyalty_consents c where c.membership_id = m.id and c.consent_type = 'sms_marketing' order by c.recorded_at desc limit 1), false) as sms_marketing
       from public.loyalty_memberships m
       where m.establishment_id = v_user and not m.is_test and m.status <> 'deleted'
       order by m.enrolled_at desc limit 1000) z), '[]'::jsonb),
    'visits', coalesce((select jsonb_agg(row_to_json(z) order by z.requested_at desc) from (
       select x.id, x.membership_id, m.first_name, m.last_name, m.email, x.requested_at, x.approved_at, x.local_visit_date,
              x.status, x.validation_method, x.rejection_reason
       from public.loyalty_visits x join public.loyalty_memberships m on m.id = x.membership_id
       where x.establishment_id = v_user and not x.is_test
       order by x.requested_at desc limit 500) z), '[]'::jsonb),
    'rewards', coalesce((select jsonb_agg(row_to_json(z) order by z.unlocked_at desc) from (
       select r.id, r.membership_id, m.first_name, m.last_name, m.email, r.status, r.unlocked_at, r.redeemed_at,
              r.reward_snapshot ->> 'description' as description
       from public.loyalty_rewards r join public.loyalty_memberships m on m.id = r.membership_id
       where m.establishment_id = v_user and not r.is_test
       order by r.unlocked_at desc limit 500) z), '[]'::jsonb)
  );
end $$;

-- Validate a pending visit ("Validation en caisse" mode): +1 point, reward unlock if reached.
create or replace function public.merchant_review_visit(p_visit_id uuid, p_approve boolean, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_visit public.loyalty_visits; v_version public.loyalty_program_versions;
        v_balance integer; v_reward uuid; v_unlocked boolean := false;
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
  update public.loyalty_memberships set points_balance = points_balance + 1, last_visit_at = now()
    where id = v_visit.membership_id returning points_balance into v_balance;
  insert into public.loyalty_point_transactions (membership_id, visit_id, points_delta, transaction_type, performed_by)
  values (v_visit.membership_id, v_visit.id, 1, 'visit', v_user);
  select v.* into v_version from public.loyalty_program_versions v join public.loyalty_programs p on p.id = v.program_id
    where p.establishment_id = v_user order by v.version_number desc limit 1;
  if v_balance >= v_version.points_required then
    insert into public.loyalty_rewards (membership_id, program_version_id, reward_snapshot)
    values (v_visit.membership_id, v_version.id, jsonb_build_object('description', v_version.reward_description, 'type', v_version.reward_type, 'value', v_version.reward_value))
    returning id into v_reward;
    update public.loyalty_memberships set points_balance = points_balance - v_version.points_required where id = v_visit.membership_id;
    insert into public.loyalty_point_transactions (membership_id, reward_id, points_delta, transaction_type, performed_by)
    values (v_visit.membership_id, v_reward, -v_version.points_required, 'reward_unlock', v_user);
    v_unlocked := true;
  end if;
  return jsonb_build_object('status', 'approved', 'reward_unlocked', v_unlocked);
end $$;

-- Mark an available reward as used at the till.
create or replace function public.merchant_redeem_reward(p_reward_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_reward public.loyalty_rewards;
begin
  if v_user is null then raise exception 'merchant_auth_required'; end if;
  select r.* into v_reward from public.loyalty_rewards r join public.loyalty_memberships m on m.id = r.membership_id
    where r.id = p_reward_id and m.establishment_id = v_user for update of r;
  if v_reward.id is null then raise exception 'reward_not_found'; end if;
  if v_reward.status <> 'available' then raise exception 'reward_not_available'; end if;
  update public.loyalty_rewards set status = 'redeemed', redeemed_at = now(), redeemed_by = v_user where id = v_reward.id;
  insert into public.loyalty_audit_logs (establishment_id, actor_id, event_type, entity_reference)
  values (v_user, v_user, 'reward_redeemed', v_reward.id::text);
  return jsonb_build_object('status', 'redeemed');
end $$;

revoke all on function public.get_my_loyalty_overview() from public;
revoke all on function public.merchant_review_visit(uuid, boolean, text) from public;
revoke all on function public.merchant_redeem_reward(uuid) from public;
grant execute on function public.get_my_loyalty_overview() to authenticated;
grant execute on function public.merchant_review_visit(uuid, boolean, text) to authenticated;
grant execute on function public.merchant_redeem_reward(uuid) to authenticated;

notify pgrst, 'reload schema';
