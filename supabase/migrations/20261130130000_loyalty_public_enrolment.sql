-- Phase 2/3 foundation: verified customer enrolment and private card retrieval.

alter table public.loyalty_memberships
  add column if not exists first_name text,
  add column if not exists last_name text,
  add column if not exists phone text;

create or replace function public.enroll_in_loyalty_program(
  p_public_token text,
  p_first_name text,
  p_last_name text default null,
  p_phone text default null,
  p_email_marketing boolean default false,
  p_sms_marketing boolean default false,
  p_policy_version text default '2026-11-30'
) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_program public.loyalty_programs;
  v_membership public.loyalty_memberships;
  v_confirmed_at timestamptz;
begin
  if v_user is null then raise exception 'customer_auth_required'; end if;
  select email_confirmed_at into v_confirmed_at from auth.users where id = v_user;
  if v_confirmed_at is null then raise exception 'verified_email_required'; end if;
  if char_length(trim(coalesce(p_first_name,''))) < 1 then raise exception 'first_name_required'; end if;

  select * into v_program from public.loyalty_programs
    where public_token = p_public_token and status = 'active';
  if v_program.id is null then raise exception 'programme_unavailable'; end if;

  insert into public.loyalty_memberships(establishment_id,customer_id,first_name,last_name,phone,is_test)
  values(v_program.establishment_id,v_user,trim(p_first_name),nullif(trim(p_last_name),''),nullif(trim(p_phone),''),false)
  on conflict(establishment_id,customer_id,is_test) do update set
    first_name=excluded.first_name,last_name=excluded.last_name,phone=excluded.phone
  returning * into v_membership;

  insert into public.loyalty_consents(membership_id,consent_type,consent_status,policy_version)
  values
    (v_membership.id,'privacy_notice',true,p_policy_version),
    (v_membership.id,'email_marketing',p_email_marketing,p_policy_version),
    (v_membership.id,'sms_marketing',p_sms_marketing,p_policy_version);

  insert into public.loyalty_audit_logs(establishment_id,actor_id,event_type,entity_reference,metadata)
  values(v_program.establishment_id,v_user,'customer_enrolled',v_membership.id::text,jsonb_build_object('is_test',false));

  return jsonb_build_object('membership_id',v_membership.id,'points_balance',v_membership.points_balance,
    'enrolled_at',v_membership.enrolled_at,'first_name',v_membership.first_name);
end $$;

create or replace function public.get_my_loyalty_card(p_public_token text)
returns jsonb language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'membership_id',m.id,'first_name',m.first_name,'points_balance',m.points_balance,
    'enrolled_at',m.enrolled_at,'last_visit_at',m.last_visit_at,'membership_status',m.status,
    'business_name',b.business_name,'logo_url',b.image_url,'programme_status',p.status,
    'points_required',v.points_required,'reward_description',v.reward_description,'terms',v.terms,
    'available_rewards',coalesce((select count(*) from public.loyalty_rewards r where r.membership_id=m.id and r.status='available' and not r.is_test),0)
  )
  from public.loyalty_programs p
  join public.butcher_profiles b on b.id=p.establishment_id
  join public.loyalty_memberships m on m.establishment_id=p.establishment_id and m.customer_id=auth.uid() and not m.is_test
  join lateral (select * from public.loyalty_program_versions x where x.program_id=p.id order by x.version_number desc limit 1) v on true
  where p.public_token=p_public_token
$$;

revoke all on function public.enroll_in_loyalty_program(text,text,text,text,boolean,boolean,text) from public;
revoke all on function public.get_my_loyalty_card(text) from public;
grant execute on function public.enroll_in_loyalty_program(text,text,text,text,boolean,boolean,text) to authenticated;
grant execute on function public.get_my_loyalty_card(text) to authenticated;

notify pgrst, 'reload schema';
