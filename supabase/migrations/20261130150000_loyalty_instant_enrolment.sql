-- Instant customer enrolment (no confirmation e-mail) + automatic points on scan.
-- A membership no longer needs a Supabase auth user: the customer's phone keeps a
-- secret member_token (returned once at enrolment) that identifies the card on later scans.
-- Safe to run more than once.

alter table public.loyalty_memberships alter column customer_id drop not null;
alter table public.loyalty_memberships
  add column if not exists email text,
  add column if not exists member_token text default encode(extensions.gen_random_bytes(24), 'hex'),
  add column if not exists welcome_email_sent_at timestamptz;
update public.loyalty_memberships set member_token = encode(extensions.gen_random_bytes(24), 'hex') where member_token is null;
alter table public.loyalty_memberships alter column member_token set not null;
create unique index if not exists loyalty_memberships_member_token_key on public.loyalty_memberships (member_token);
create unique index if not exists loyalty_memberships_email_key
  on public.loyalty_memberships (establishment_id, lower(email), is_test) where email is not null;

alter table public.loyalty_visits alter column customer_id drop not null;
create unique index if not exists loyalty_one_visit_per_member_day
  on public.loyalty_visits (membership_id, local_visit_date) where status in ('approved','pending');

-- ---------- internal helpers (not callable from the browser) ----------

create or replace function public._loyalty_card_json(p_membership_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'first_name', m.first_name, 'points_balance', m.points_balance, 'last_visit_at', m.last_visit_at,
    'business_name', b.business_name, 'city', b.city, 'address', b.address, 'postal_code', b.postal_code,
    'logo_url', b.image_url, 'public_token', p.public_token, 'validation_mode', p.validation_mode,
    'points_required', v.points_required, 'reward_description', v.reward_description, 'terms', v.terms,
    'available_rewards', (select count(*) from public.loyalty_rewards r where r.membership_id = m.id and r.status = 'available' and not r.is_test),
    'visited_today', exists(select 1 from public.loyalty_visits x where x.membership_id = m.id
                            and x.local_visit_date = (now() at time zone 'Europe/Paris')::date and x.status in ('approved','pending'))
  )
  from public.loyalty_memberships m
  join public.loyalty_programs p on p.establishment_id = m.establishment_id
  join public.butcher_profiles b on b.id = m.establishment_id
  join lateral (select * from public.loyalty_program_versions x where x.program_id = p.id order by x.version_number desc limit 1) v on true
  where m.id = p_membership_id
$$;

create or replace function public._loyalty_record_visit(p_program_id uuid, p_membership_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_program public.loyalty_programs;
  v_member public.loyalty_memberships;
  v_version public.loyalty_program_versions;
  v_date date := (now() at time zone 'Europe/Paris')::date;
  v_status public.loyalty_visit_status;
  v_visit uuid; v_reward uuid; v_balance integer; v_unlocked boolean := false;
begin
  select * into v_program from public.loyalty_programs where id = p_program_id;
  select * into v_member from public.loyalty_memberships where id = p_membership_id for update;
  if v_member.status <> 'active' then return jsonb_build_object('result','membership_inactive'); end if;
  v_status := case when v_program.validation_mode = 'automatic' then 'approved' else 'pending' end;
  begin
    insert into public.loyalty_visits (establishment_id, customer_id, membership_id, local_visit_date, validation_method, status, approved_at)
    values (v_member.establishment_id, v_member.customer_id, v_member.id, v_date, v_program.validation_mode, v_status,
            case when v_status = 'approved' then now() end)
    returning id into v_visit;
  exception when unique_violation then
    return jsonb_build_object('result','already_today');
  end;
  if v_status = 'approved' then
    update public.loyalty_memberships set points_balance = points_balance + 1, last_visit_at = now()
      where id = v_member.id returning points_balance into v_balance;
    insert into public.loyalty_point_transactions (membership_id, visit_id, points_delta, transaction_type)
    values (v_member.id, v_visit, 1, 'visit');
    select * into v_version from public.loyalty_program_versions where program_id = v_program.id order by version_number desc limit 1;
    if v_balance >= v_version.points_required then
      insert into public.loyalty_rewards (membership_id, program_version_id, reward_snapshot)
      values (v_member.id, v_version.id, jsonb_build_object('description', v_version.reward_description,
              'type', v_version.reward_type, 'value', v_version.reward_value))
      returning id into v_reward;
      update public.loyalty_memberships set points_balance = points_balance - v_version.points_required where id = v_member.id;
      insert into public.loyalty_point_transactions (membership_id, reward_id, points_delta, transaction_type)
      values (v_member.id, v_reward, -v_version.points_required, 'reward_unlock');
      v_unlocked := true;
    end if;
  end if;
  return jsonb_build_object('result', v_status, 'reward_unlocked', v_unlocked);
end $$;

-- ---------- public API (anon) ----------

create or replace function public.public_enroll_loyalty(
  p_public_token text,
  p_first_name text,
  p_email text,
  p_last_name text default null,
  p_phone text default null,
  p_email_marketing boolean default false,
  p_sms_marketing boolean default false,
  p_policy_version text default '2026-11-30'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_program public.loyalty_programs;
  v_member public.loyalty_memberships;
  v_email text := lower(trim(coalesce(p_email, '')));
  v_visit jsonb; v_new boolean := false;
begin
  if char_length(trim(coalesce(p_first_name, ''))) < 1 then raise exception 'first_name_required'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' or char_length(v_email) > 254 then raise exception 'invalid_email'; end if;
  select * into v_program from public.loyalty_programs where public_token = p_public_token and status = 'active';
  if v_program.id is null then raise exception 'programme_unavailable'; end if;

  select * into v_member from public.loyalty_memberships
    where establishment_id = v_program.establishment_id and lower(email) = v_email and not is_test;
  if v_member.id is null then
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
  end if;

  v_visit := public._loyalty_record_visit(v_program.id, v_member.id);
  return public._loyalty_card_json(v_member.id)
    || jsonb_build_object('member_token', v_member.member_token, 'is_new', v_new, 'visit', v_visit);
end $$;

create or replace function public.public_loyalty_scan(p_public_token text, p_member_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_program public.loyalty_programs; v_member public.loyalty_memberships; v_visit jsonb;
begin
  select * into v_program from public.loyalty_programs where public_token = p_public_token and status = 'active';
  if v_program.id is null then raise exception 'programme_unavailable'; end if;
  select * into v_member from public.loyalty_memberships
    where member_token = p_member_token and establishment_id = v_program.establishment_id;
  if v_member.id is null then return null; end if;
  v_visit := public._loyalty_record_visit(v_program.id, v_member.id);
  return public._loyalty_card_json(v_member.id) || jsonb_build_object('visit', v_visit);
end $$;

-- View a card without recording a visit (used by the "Voir ma carte" link in the e-mail).
create or replace function public.public_loyalty_card(p_public_token text, p_member_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select public._loyalty_card_json(m.id)
  from public.loyalty_programs p
  join public.loyalty_memberships m on m.establishment_id = p.establishment_id and m.member_token = p_member_token
  where p.public_token = p_public_token and p.status in ('active','suspended')
$$;

-- Returns the welcome e-mail data exactly once per membership (used by the PHP mailer).
create or replace function public.claim_loyalty_welcome_email(p_member_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_member public.loyalty_memberships;
begin
  update public.loyalty_memberships set welcome_email_sent_at = now()
    where member_token = p_member_token and email is not null and welcome_email_sent_at is null
    returning * into v_member;
  if v_member.id is null then return null; end if;
  return public._loyalty_card_json(v_member.id) || jsonb_build_object('email', v_member.email);
end $$;

revoke all on function public._loyalty_card_json(uuid) from public, anon, authenticated;
revoke all on function public._loyalty_record_visit(uuid, uuid) from public, anon, authenticated;
revoke all on function public.public_enroll_loyalty(text,text,text,text,text,boolean,boolean,text) from public;
revoke all on function public.public_loyalty_scan(text,text) from public;
revoke all on function public.claim_loyalty_welcome_email(text) from public;
revoke all on function public.public_loyalty_card(text,text) from public;
grant execute on function public.public_loyalty_card(text,text) to anon, authenticated;
grant execute on function public.public_enroll_loyalty(text,text,text,text,text,boolean,boolean,text) to anon, authenticated;
grant execute on function public.public_loyalty_scan(text,text) to anon, authenticated;
grant execute on function public.claim_loyalty_welcome_email(text) to anon, authenticated;

notify pgrst, 'reload schema';
