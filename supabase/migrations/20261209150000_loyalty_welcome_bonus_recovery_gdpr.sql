-- Customer-facing improvements for the public loyalty card:
--   1. Welcome bonus: new members start with free stamps (1 by default, 0-3, set by the shop).
--   2. Secure card recovery on a new phone: a 6-digit code is e-mailed, the card is restored only with it.
--      The old e-mail-only lookup (public_loyalty_return) is closed to the browser.
--   3. GDPR self-service: the customer can download or delete their own data with the card's secret token.
-- Safe to run more than once.

-- ---------- 1. Welcome bonus ----------
alter table public.loyalty_programs
  add column if not exists welcome_bonus_points integer not null default 1
    check (welcome_bonus_points between 0 and 3);

alter table public.loyalty_point_transactions drop constraint if exists loyalty_point_transactions_transaction_type_check;
alter table public.loyalty_point_transactions add constraint loyalty_point_transactions_transaction_type_check
  check (transaction_type in ('visit','reward_unlock','manual_adjustment','reconciliation','welcome_bonus','referral','push_bonus'));

create or replace function public.save_my_welcome_bonus(p_points integer)
returns integer language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'merchant_auth_required'; end if;
  if p_points is null or p_points not between 0 and 3 then raise exception 'invalid_welcome_bonus'; end if;
  update public.loyalty_programs set welcome_bonus_points = p_points, updated_at = now() where establishment_id = v_user;
  if not found then raise exception 'programme_not_found'; end if;
  insert into public.loyalty_audit_logs(establishment_id,actor_id,event_type,entity_reference,metadata)
  values(v_user,v_user,'welcome_bonus_updated',v_user::text,jsonb_build_object('points',p_points));
  return p_points;
end $$;
revoke all on function public.save_my_welcome_bonus(integer) from public, anon;
grant execute on function public.save_my_welcome_bonus(integer) to authenticated;

-- Same signature as before: the bonus is added once, when the card is created.
create or replace function public.public_enroll_loyalty(
  p_public_token text,
  p_first_name text,
  p_email text,
  p_last_name text default null,
  p_phone text default null,
  p_email_marketing boolean default false,
  p_sms_marketing boolean default false,
  p_policy_version text default '2026-11-30',
  p_device text default null,
  p_latitude double precision default null,
  p_longitude double precision default null,
  p_accuracy double precision default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_program public.loyalty_programs;
  v_member public.loyalty_memberships;
  v_email text := lower(trim(coalesce(p_email, '')));
  v_visit jsonb; v_new boolean := false; v_hash text; v_bonus integer := 0;
begin
  if char_length(trim(coalesce(p_first_name, ''))) < 1 then raise exception 'first_name_required'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' or char_length(v_email) > 254 then raise exception 'invalid_email'; end if;
  select * into v_program from public.loyalty_programs where public_token = p_public_token and status = 'active';
  if v_program.id is null then raise exception 'programme_unavailable'; end if;

  select * into v_member from public.loyalty_memberships
    where establishment_id = v_program.establishment_id and lower(email) = v_email and not is_test;
  if v_member.id is not null then
    -- The e-mail already has a card: it is only restored with a code sent to that address.
    return jsonb_build_object('error','email_exists');
  end if;

  v_hash := public._loyalty_phone_hash(v_program, p_device);
  if v_hash is not null then
    perform pg_advisory_xact_lock(hashtext(v_hash));
    delete from public.loyalty_signup_phones where created_at < now() - interval '2 days';
    if (select count(*) from public.loyalty_signup_phones where phone_hash = v_hash) >= v_program.max_cards_per_phone then
      if not exists(select 1 from public.loyalty_audit_logs where entity_reference = left(v_hash,16) and event_type = 'card_limit_reached') then
        insert into public.loyalty_audit_logs(establishment_id,event_type,entity_reference,metadata)
        values(v_program.establishment_id,'card_limit_reached',left(v_hash,16),jsonb_build_object('limit',v_program.max_cards_per_phone));
      end if;
      return jsonb_build_object('error','card_limit');
    end if;
    insert into public.loyalty_signup_phones(program_id,phone_hash) values(v_program.id,v_hash);
  end if;

  insert into public.loyalty_memberships (establishment_id, email, first_name, last_name, phone, is_test)
  values (v_program.establishment_id, v_email, left(trim(p_first_name), 80),
          nullif(left(trim(coalesce(p_last_name, '')), 80), ''), nullif(left(trim(coalesce(p_phone, '')), 30), ''), false)
  returning * into v_member;
  v_new := true;
  insert into public.loyalty_consents (membership_id, consent_type, consent_status, policy_version) values
    (v_member.id, 'privacy_notice', true, p_policy_version),
    (v_member.id, 'email_marketing', coalesce(p_email_marketing, false), p_policy_version),
    (v_member.id, 'sms_marketing', coalesce(p_sms_marketing, false), p_policy_version);
  insert into public.loyalty_audit_logs (establishment_id, event_type, entity_reference, metadata)
  values (v_program.establishment_id, 'customer_enrolled', v_member.id::text, jsonb_build_object('channel', 'qr_instant'));

  -- Welcome bonus. points_required is at least 5 and the bonus at most 3, so it never unlocks a reward by itself.
  v_bonus := coalesce(v_program.welcome_bonus_points, 0);
  if v_bonus > 0 then
    update public.loyalty_memberships set points_balance = points_balance + v_bonus where id = v_member.id;
    insert into public.loyalty_point_transactions(membership_id, points_delta, transaction_type, reason)
    values (v_member.id, v_bonus, 'welcome_bonus', 'Bonus de bienvenue');
  end if;

  v_visit := public._loyalty_scan_visit(v_program, v_member.id, p_latitude, p_longitude, p_accuracy);
  return public._loyalty_card_json(v_member.id)
    || jsonb_build_object('member_token', v_member.member_token, 'is_new', v_new, 'visit', v_visit, 'welcome_bonus', v_bonus);
end $$;
grant execute on function public.public_enroll_loyalty(text,text,text,text,text,boolean,boolean,text,text,double precision,double precision,double precision) to anon,authenticated;

create or replace function public.get_public_loyalty_program(p_public_token text)
returns jsonb language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('public_token',p.public_token,'status',p.status,'name',p.name,
    'business_name',b.business_name,'logo_url',b.image_url,'city',b.city,
    'card_logo_url',b.logo_url,'primary_color',p.primary_color,
    'location_required',p.location_required and b.latitude is not null and b.longitude is not null,
    'welcome_bonus_points',p.welcome_bonus_points,
    'points_required',v.points_required,'reward_type',v.reward_type,
    'reward_value',v.reward_value,'reward_description',v.reward_description,'terms',v.terms)
  from public.loyalty_programs p join public.butcher_profiles b on b.id=p.establishment_id
  join lateral (select * from public.loyalty_program_versions x where x.program_id=p.id order by x.version_number desc limit 1) v on true
  where p.public_token=p_public_token and p.status in ('active','suspended')
$$;

-- ---------- 2. Secure card recovery ----------
-- Only the hash of the code is stored. Not readable from the browser.
create table if not exists public.loyalty_recovery_codes (
  id bigint generated always as identity primary key,
  membership_id uuid not null references public.loyalty_memberships(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.loyalty_recovery_codes enable row level security;
revoke all on public.loyalty_recovery_codes from anon, authenticated;
create index if not exists loyalty_recovery_codes_member_idx on public.loyalty_recovery_codes(membership_id, created_at desc);

create or replace function public._loyalty_code_hash(p_membership_id uuid, p_code text)
returns text language sql immutable set search_path = public as $$
  select encode(extensions.digest(p_membership_id::text || ':' || coalesce(p_code,''), 'sha256'), 'hex')
$$;
revoke all on function public._loyalty_code_hash(uuid,text) from public, anon, authenticated;

-- Called only by the loyalty-card-recovery Edge Function (service role), which e-mails the code.
-- Returns null when no card matches, so the function can answer the same way in every case.
create or replace function public.loyalty_issue_recovery_code(p_public_token text, p_email text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_program public.loyalty_programs; v_member public.loyalty_memberships; v_shop public.butcher_profiles; v_code text;
begin
  select * into v_program from public.loyalty_programs where public_token = p_public_token and status in ('active','suspended');
  if v_program.id is null then return null; end if;
  select * into v_member from public.loyalty_memberships
    where establishment_id = v_program.establishment_id and lower(email) = lower(trim(coalesce(p_email,'')))
      and not is_test and status <> 'deleted';
  if v_member.id is null then return null; end if;
  delete from public.loyalty_recovery_codes where created_at < now() - interval '1 day';
  -- At most 3 codes an hour for one card (protects the customer's inbox and limits guessing).
  if (select count(*) from public.loyalty_recovery_codes where membership_id = v_member.id and created_at > now() - interval '1 hour') >= 3 then
    return jsonb_build_object('throttled', true);
  end if;
  -- Earlier codes stop working as soon as a new one is sent.
  update public.loyalty_recovery_codes set expires_at = now() where membership_id = v_member.id and used_at is null and expires_at > now();
  v_code := lpad((abs(('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
  insert into public.loyalty_recovery_codes(membership_id, code_hash, expires_at)
  values (v_member.id, public._loyalty_code_hash(v_member.id, v_code), now() + interval '15 minutes');
  insert into public.loyalty_audit_logs(establishment_id,event_type,entity_reference,metadata)
  values (v_program.establishment_id,'card_recovery_requested',v_member.id::text,'{}'::jsonb);
  select * into v_shop from public.butcher_profiles where id = v_program.establishment_id;
  return jsonb_build_object('code', v_code, 'email', v_member.email, 'first_name', v_member.first_name,
    'business_name', v_shop.business_name, 'primary_color', v_program.primary_color, 'public_token', v_program.public_token);
end $$;
revoke all on function public.loyalty_issue_recovery_code(text,text) from public, anon, authenticated;
grant execute on function public.loyalty_issue_recovery_code(text,text) to service_role;

-- The customer types the code received by e-mail. Errors are returned (not raised) so failed attempts are kept.
create or replace function public.public_loyalty_recover(p_public_token text, p_email text, p_code text,
  p_latitude double precision default null, p_longitude double precision default null, p_accuracy double precision default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_program public.loyalty_programs; v_member public.loyalty_memberships; v_row public.loyalty_recovery_codes; v_visit jsonb;
begin
  select * into v_program from public.loyalty_programs where public_token = p_public_token and status in ('active','suspended');
  if v_program.id is null then raise exception 'programme_unavailable'; end if;
  select * into v_member from public.loyalty_memberships
    where establishment_id = v_program.establishment_id and lower(email) = lower(trim(coalesce(p_email,'')))
      and not is_test and status <> 'deleted';
  if v_member.id is null then return jsonb_build_object('error','code_invalid'); end if;
  select * into v_row from public.loyalty_recovery_codes
    where membership_id = v_member.id and used_at is null and expires_at > now() and attempts < 5
    order by created_at desc limit 1 for update;
  if v_row.id is null then return jsonb_build_object('error','code_expired'); end if;
  if v_row.code_hash <> public._loyalty_code_hash(v_member.id, regexp_replace(coalesce(p_code,''), '\D', '', 'g')) then
    update public.loyalty_recovery_codes set attempts = attempts + 1 where id = v_row.id;
    return jsonb_build_object('error', case when v_row.attempts + 1 >= 5 then 'code_expired' else 'code_invalid' end);
  end if;
  update public.loyalty_recovery_codes set used_at = now() where id = v_row.id;
  insert into public.loyalty_audit_logs(establishment_id,event_type,entity_reference,metadata)
  values (v_program.establishment_id,'card_recovered',v_member.id::text,'{}'::jsonb);
  if v_program.status = 'active' then
    v_visit := public._loyalty_scan_visit(v_program, v_member.id, p_latitude, p_longitude, p_accuracy);
  end if;
  return public._loyalty_card_json(v_member.id)
    || jsonb_build_object('member_token', v_member.member_token, 'is_new', false, 'visit', coalesce(v_visit, '{}'::jsonb));
end $$;
revoke all on function public.public_loyalty_recover(text,text,text,double precision,double precision,double precision) from public;
grant execute on function public.public_loyalty_recover(text,text,text,double precision,double precision,double precision) to anon, authenticated;

-- Knowing an e-mail address is no longer enough to open someone's card.
revoke all on function public.public_loyalty_return(text,text,double precision,double precision,double precision) from public, anon, authenticated;

-- ---------- 3. GDPR self-service ----------
create or replace function public._loyalty_member_by_token(p_public_token text, p_member_token text)
returns public.loyalty_memberships language sql stable security definer set search_path = public as $$
  select m.* from public.loyalty_memberships m
  join public.loyalty_programs p on p.establishment_id = m.establishment_id
  where p.public_token = p_public_token and m.member_token = p_member_token and not m.is_test
    and coalesce(p_member_token,'') <> ''
$$;
revoke all on function public._loyalty_member_by_token(text,text) from public, anon, authenticated;

-- Right of access and portability (GDPR art. 15 and 20): everything kept about this card, in JSON.
create or replace function public.public_loyalty_export(p_public_token text, p_member_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_member public.loyalty_memberships; v_shop public.butcher_profiles; v_data jsonb;
begin
  v_member := public._loyalty_member_by_token(p_public_token, p_member_token);
  if v_member.id is null then raise exception 'card_not_found'; end if;
  select * into v_shop from public.butcher_profiles where id = v_member.establishment_id;
  v_data := jsonb_build_object(
    'exported_at', now(),
    'controller', jsonb_build_object('business_name', v_shop.business_name, 'address', v_shop.address,
      'postal_code', v_shop.postal_code, 'city', v_shop.city),
    'processor', 'SB Marketing - https://www.sbmarketing.fr',
    'profile', jsonb_build_object('first_name', v_member.first_name, 'last_name', v_member.last_name,
      'email', v_member.email, 'phone', v_member.phone, 'enrolled_at', v_member.enrolled_at,
      'last_visit_at', v_member.last_visit_at, 'points_balance', v_member.points_balance, 'status', v_member.status),
    'consents', coalesce((select jsonb_agg(jsonb_build_object('type', c.consent_type, 'accepted', c.consent_status,
      'policy_version', c.policy_version, 'recorded_at', c.recorded_at) order by c.recorded_at)
      from public.loyalty_consents c where c.membership_id = v_member.id), '[]'::jsonb),
    'visits', coalesce((select jsonb_agg(jsonb_build_object('date', x.local_visit_date, 'requested_at', x.requested_at,
      'status', x.status, 'approved_at', x.approved_at) order by x.requested_at)
      from public.loyalty_visits x where x.membership_id = v_member.id), '[]'::jsonb),
    'rewards', coalesce((select jsonb_agg(jsonb_build_object('reward', r.reward_snapshot->>'description', 'status', r.status,
      'unlocked_at', r.unlocked_at, 'redeemed_at', r.redeemed_at) order by r.unlocked_at)
      from public.loyalty_rewards r where r.membership_id = v_member.id), '[]'::jsonb),
    'points_history', coalesce((select jsonb_agg(jsonb_build_object('date', t.created_at, 'points', t.points_delta,
      'type', t.transaction_type) order by t.created_at)
      from public.loyalty_point_transactions t where t.membership_id = v_member.id), '[]'::jsonb),
    'emails', coalesce((select jsonb_agg(jsonb_build_object('type', e.event_type, 'status', e.status,
      'created_at', e.created_at, 'sent_at', e.sent_at) order by e.created_at)
      from public.loyalty_email_events e where e.membership_id = v_member.id), '[]'::jsonb)
  );
  insert into public.loyalty_audit_logs(establishment_id,event_type,entity_reference,metadata)
  values (v_member.establishment_id,'customer_data_exported',v_member.id::text,'{}'::jsonb);
  return v_data;
end $$;
revoke all on function public.public_loyalty_export(text,text) from public;
grant execute on function public.public_loyalty_export(text,text) to anon, authenticated;

-- Right to erasure (GDPR art. 17): the card and everything linked to it is deleted for good.
-- Visits, rewards, points, consents, e-mails and recovery codes go with it (on delete cascade).
create or replace function public.public_loyalty_delete(p_public_token text, p_member_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_member public.loyalty_memberships;
begin
  v_member := public._loyalty_member_by_token(p_public_token, p_member_token);
  if v_member.id is null then raise exception 'card_not_found'; end if;
  delete from public.loyalty_audit_logs where entity_reference = v_member.id::text;
  -- Points first: they point at visits and rewards without a cascade.
  delete from public.loyalty_point_transactions where membership_id = v_member.id;
  delete from public.loyalty_memberships where id = v_member.id;
  -- Kept for the shop's statistics, without anything that identifies the customer.
  insert into public.loyalty_audit_logs(establishment_id,event_type,entity_reference,metadata)
  values (v_member.establishment_id,'customer_self_deleted',null,'{}'::jsonb);
  return jsonb_build_object('deleted', true);
end $$;
revoke all on function public.public_loyalty_delete(text,text) from public;
grant execute on function public.public_loyalty_delete(text,text) to anon, authenticated;

notify pgrst, 'reload schema';
