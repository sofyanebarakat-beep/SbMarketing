-- Two protections set per shop by the platform admin:
--   1. visits only count near the shop (off by default, needs the shop's position);
--   2. a maximum number of new cards a day from one phone.
-- The customer's position is never stored, only the distance of a refused scan.
-- Safe to run more than once.

alter table public.loyalty_programs
  add column if not exists location_required boolean not null default false,
  add column if not exists max_cards_per_phone integer not null default 3 check (max_cards_per_phone between 1 and 20);

-- Anonymous daily fingerprint of the phones that created a card. The day and the shop are part of the
-- fingerprint, so it cannot follow anyone; rows are deleted after two days. Not readable from the browser.
create table if not exists public.loyalty_signup_phones (
  id bigint generated always as identity primary key,
  program_id uuid not null references public.loyalty_programs(id) on delete cascade,
  phone_hash text not null,
  created_at timestamptz not null default now()
);
alter table public.loyalty_signup_phones enable row level security;
revoke all on public.loyalty_signup_phones from anon, authenticated;
create index if not exists loyalty_signup_phones_hash_idx on public.loyalty_signup_phones(phone_hash);

-- Null when the phone cannot be identified (older pages, no address): no limit is applied then.
create or replace function public._loyalty_phone_hash(p_program public.loyalty_programs, p_device text)
returns text language plpgsql stable security definer set search_path = public as $$
declare h json := nullif(current_setting('request.headers', true),'')::json; v_ip text;
begin
  v_ip := trim(coalesce(h->>'cf-connecting-ip', split_part(h->>'x-forwarded-for', ',', 1)));
  if coalesce(v_ip,'') = '' or nullif(trim(p_device),'') is null then return null; end if;
  -- One home or phone has a whole IPv6 /64 range.
  begin
    if family(v_ip::inet) = 6 then v_ip := network(set_masklen(v_ip::inet, 64))::text; end if;
  exception when others then return null; end;
  return encode(extensions.digest(concat_ws('|', p_program.id, p_program.created_at, (now() at time zone 'Europe/Paris')::date,
    v_ip, h->>'user-agent', left(p_device, 120)), 'sha256'), 'hex');
end $$;

-- Records a visit after checking, when the shop asks for it, that the phone is near the shop.
create or replace function public._loyalty_scan_visit(p_program public.loyalty_programs, p_membership_id uuid,
  p_latitude double precision, p_longitude double precision, p_accuracy double precision)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_date date := (now() at time zone 'Europe/Paris')::date; v_shop public.butcher_profiles; v_m double precision;
  v_allowed double precision := p_program.geofence_radius + least(p_accuracy, p_program.location_accuracy_threshold);
begin
  if not p_program.location_required
     or exists(select 1 from public.loyalty_memberships where id=p_membership_id and status<>'active')
     or exists(select 1 from public.loyalty_visits where membership_id=p_membership_id and local_visit_date=v_date and status in ('approved','pending')) then
    return public._loyalty_record_visit(p_program.id, p_membership_id);
  end if;
  select * into v_shop from public.butcher_profiles where id=p_program.establishment_id;
  if v_shop.latitude is null or v_shop.longitude is null then return public._loyalty_record_visit(p_program.id, p_membership_id); end if;
  if p_latitude is null or p_longitude is null or p_accuracy is null or p_accuracy < 0
     or p_latitude not between -90 and 90 or p_longitude not between -180 and 180 then
    return jsonb_build_object('result','location_required');
  end if;
  v_m := 6371000 * 2 * asin(least(1, sqrt(power(sin(radians(p_latitude - v_shop.latitude::float8)/2),2)
    + cos(radians(v_shop.latitude::float8)) * cos(radians(p_latitude)) * power(sin(radians(p_longitude - v_shop.longitude::float8)/2),2))));
  -- Certainly outside, even with the phone's own margin of error.
  if v_m > p_program.geofence_radius + greatest(p_accuracy, 0) then
    if not exists(select 1 from public.loyalty_audit_logs where entity_reference=p_membership_id::text
        and event_type='scan_too_far' and metadata->>'local_visit_date'=v_date::text) then
      insert into public.loyalty_audit_logs(establishment_id,event_type,entity_reference,metadata)
      values(p_program.establishment_id,'scan_too_far',p_membership_id::text,jsonb_build_object('local_visit_date',v_date,'distance_m',round(v_m)));
    end if;
    return jsonb_build_object('result','too_far');
  end if;
  -- The margin of error helps the customer, but only up to the threshold.
  if v_m > v_allowed or p_accuracy > greatest(p_program.location_accuracy_threshold, p_program.geofence_radius) then
    return jsonb_build_object('result','location_imprecise');
  end if;
  return public._loyalty_record_visit(p_program.id, p_membership_id);
end $$;

drop index if exists public.loyalty_audit_logs_scans_idx;
create index loyalty_audit_logs_scans_idx on public.loyalty_audit_logs(entity_reference,event_type)
  where event_type in ('duplicate_scan_blocked','scan_limit_reached','scan_too_far','card_limit_reached');

-- The public functions receive the position (and the phone description at sign-up). Calls without them still work.
drop function if exists public.public_loyalty_scan(text,text);
create or replace function public.public_loyalty_scan(p_public_token text, p_member_token text,
  p_latitude double precision default null, p_longitude double precision default null, p_accuracy double precision default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_program public.loyalty_programs; v_member public.loyalty_memberships; v_visit jsonb;
begin
  select * into v_program from public.loyalty_programs where public_token = p_public_token and status = 'active';
  if v_program.id is null then raise exception 'programme_unavailable'; end if;
  select * into v_member from public.loyalty_memberships
    where member_token = p_member_token and establishment_id = v_program.establishment_id;
  if v_member.id is null then return null; end if;
  v_visit := public._loyalty_scan_visit(v_program, v_member.id, p_latitude, p_longitude, p_accuracy);
  return public._loyalty_card_json(v_member.id) || jsonb_build_object('visit', v_visit);
end $$;

drop function if exists public.public_loyalty_return(text,text);
create or replace function public.public_loyalty_return(p_public_token text, p_email text,
  p_latitude double precision default null, p_longitude double precision default null, p_accuracy double precision default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_program public.loyalty_programs; v_member public.loyalty_memberships; v_visit jsonb;
begin
  select * into v_program from public.loyalty_programs where public_token = p_public_token and status = 'active';
  if v_program.id is null then raise exception 'programme_unavailable'; end if;
  select * into v_member from public.loyalty_memberships
    where establishment_id = v_program.establishment_id and lower(email) = lower(trim(coalesce(p_email,''))) and not is_test;
  if v_member.id is null then return null; end if;
  v_visit := public._loyalty_scan_visit(v_program, v_member.id, p_latitude, p_longitude, p_accuracy);
  return public._loyalty_card_json(v_member.id)
    || jsonb_build_object('member_token', v_member.member_token, 'is_new', false, 'visit', v_visit);
end $$;

drop function if exists public.public_enroll_loyalty(text,text,text,text,text,boolean,boolean,text);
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
  v_visit jsonb; v_new boolean := false; v_hash text;
begin
  if char_length(trim(coalesce(p_first_name, ''))) < 1 then raise exception 'first_name_required'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' or char_length(v_email) > 254 then raise exception 'invalid_email'; end if;
  select * into v_program from public.loyalty_programs where public_token = p_public_token and status = 'active';
  if v_program.id is null then raise exception 'programme_unavailable'; end if;

  select * into v_member from public.loyalty_memberships
    where establishment_id = v_program.establishment_id and lower(email) = v_email and not is_test;
  if v_member.id is null then
    v_hash := public._loyalty_phone_hash(v_program, p_device);
    if v_hash is not null then
      perform pg_advisory_xact_lock(hashtext(v_hash));
      delete from public.loyalty_signup_phones where created_at < now() - interval '2 days';
      if (select count(*) from public.loyalty_signup_phones where phone_hash = v_hash) >= v_program.max_cards_per_phone then
        -- Returned, not raised, so that the alert below is kept (once a day for each phone).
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
  end if;

  v_visit := public._loyalty_scan_visit(v_program, v_member.id, p_latitude, p_longitude, p_accuracy);
  return public._loyalty_card_json(v_member.id)
    || jsonb_build_object('member_token', v_member.member_token, 'is_new', v_new, 'visit', v_visit);
end $$;

create or replace function public.get_public_loyalty_program(p_public_token text)
returns jsonb language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('public_token',p.public_token,'status',p.status,'name',p.name,
    'business_name',b.business_name,'logo_url',b.image_url,'city',b.city,
    'card_logo_url',b.logo_url,'primary_color',p.primary_color,
    'location_required',p.location_required and b.latitude is not null and b.longitude is not null,
    'points_required',v.points_required,'reward_type',v.reward_type,
    'reward_value',v.reward_value,'reward_description',v.reward_description,'terms',v.terms)
  from public.loyalty_programs p join public.butcher_profiles b on b.id=p.establishment_id
  join lateral (select * from public.loyalty_program_versions x where x.program_id=p.id order by x.version_number desc limit 1) v on true
  where p.public_token=p_public_token and p.status in ('active','suspended')
$$;

-- All the protections of one shop, saved together.
drop function if exists public.admin_set_scan_limit(uuid,integer);
create or replace function public.admin_save_loyalty_protection(p_program_id uuid, p_max_scans integer, p_max_cards integer,
  p_location_required boolean, p_radius integer, p_latitude numeric, p_longitude numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_program public.loyalty_programs;
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_location_required and (p_latitude is null or p_longitude is null) then raise exception 'position_required'; end if;
  if p_latitude not between -90 and 90 or p_longitude not between -180 and 180 then raise exception 'invalid_position'; end if;
  update public.loyalty_programs set max_scans_per_day=p_max_scans,max_cards_per_phone=p_max_cards,
    location_required=p_location_required,geofence_radius=p_radius,updated_at=now() where id=p_program_id returning * into v_program;
  if v_program.id is null then raise exception 'programme_not_found'; end if;
  if p_latitude is not null and p_longitude is not null then
    update public.butcher_profiles set latitude=p_latitude,longitude=p_longitude where id=v_program.establishment_id;
  end if;
  insert into public.loyalty_audit_logs(establishment_id,actor_id,event_type,entity_reference,metadata)
  values(v_program.establishment_id,auth.uid(),'admin_protection_updated',p_program_id::text,
    jsonb_build_object('max_scans',p_max_scans,'max_cards',p_max_cards,'location',p_location_required,'radius',p_radius));
  return jsonb_build_object('max_scans_per_day',v_program.max_scans_per_day,'max_cards_per_phone',v_program.max_cards_per_phone,
    'location_required',v_program.location_required,'geofence_radius',v_program.geofence_radius);
end $$;

revoke all on function public._loyalty_phone_hash(public.loyalty_programs,text) from public,anon,authenticated;
revoke all on function public._loyalty_scan_visit(public.loyalty_programs,uuid,double precision,double precision,double precision) from public,anon,authenticated;
revoke all on function public.admin_save_loyalty_protection(uuid,integer,integer,boolean,integer,numeric,numeric) from public,anon;
grant execute on function public.admin_save_loyalty_protection(uuid,integer,integer,boolean,integer,numeric,numeric) to authenticated;
grant execute on function public.public_loyalty_scan(text,text,double precision,double precision,double precision) to anon,authenticated;
grant execute on function public.public_loyalty_return(text,text,double precision,double precision,double precision) to anon,authenticated;
grant execute on function public.public_enroll_loyalty(text,text,text,text,text,boolean,boolean,text,text,double precision,double precision,double precision) to anon,authenticated;
notify pgrst, 'reload schema';
