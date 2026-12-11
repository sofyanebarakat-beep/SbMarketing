-- Refer a friend: the stamps are only given after a real visit of the friend at the shop:
-- a visit after the sign-up, a sign-up scan checked by location, or a visit approved by the shop.
do $$
declare v_def text := pg_get_functiondef('public._loyalty_referral_check(uuid)'::regprocedure); v_new text;
begin
  v_new := replace(v_def,
    'if not exists (select 1 from public.loyalty_visits where membership_id = v_m.id and status = ''approved'') then return null; end if;',
    'if not exists (select 1 from public.loyalty_visits x
      join public.loyalty_programs p on p.establishment_id = x.establishment_id
      join public.butcher_profiles b on b.id = x.establishment_id
      where x.membership_id = v_m.id and x.status = ''approved''
        and (x.requested_at > v_m.enrolled_at + interval ''5 minutes'' or x.approved_by is not null
             or (p.location_required and b.latitude is not null and b.longitude is not null))) then return null; end if;');
  if v_new = v_def then raise exception 'referral visit check not found'; end if;
  execute v_new;
end $$;
