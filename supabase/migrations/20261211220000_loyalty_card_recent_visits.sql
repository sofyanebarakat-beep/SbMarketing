-- The customer card lists its last visits ("Dernières visites").
create or replace function public._loyalty_card_json(p_membership_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'first_name',m.first_name,'points_balance',m.points_balance,'last_visit_at',m.last_visit_at,
    'business_name',b.business_name,'city',b.city,'address',b.address,'postal_code',b.postal_code,
    'logo_url',b.image_url,'public_token',p.public_token,'validation_mode',p.validation_mode,
    'points_required',v.points_required,'reward_description',v.reward_description,'terms',v.terms,
    'approved_visits',(select count(*) from public.loyalty_visits x where x.membership_id=m.id and x.status='approved' and not x.is_test),
    'google_review_url',case when coalesce(s.google_review_enabled,false) and b.google_review_url is not null
      and (select count(*) from public.loyalty_visits x where x.membership_id=m.id and x.status='approved' and not x.is_test)>=coalesce(s.review_after_visits,3)
      then b.google_review_url end,
    'available_rewards',(select count(*) from public.loyalty_rewards r where r.membership_id=m.id and r.status='available' and not r.is_test),
    'visited_today',exists(select 1 from public.loyalty_visits x where x.membership_id=m.id
      and x.local_visit_date=(now() at time zone 'Europe/Paris')::date and x.status in ('approved','pending')),
    'recent_visits',coalesce((select jsonb_agg(jsonb_build_object('date',r.local_visit_date,'status',r.status) order by r.requested_at desc)
      from (select x.local_visit_date,x.status,x.requested_at from public.loyalty_visits x
            where x.membership_id=m.id and not x.is_test and x.status in ('approved','pending')
            order by x.requested_at desc limit 5) r),'[]'::jsonb))
  from public.loyalty_memberships m
  join public.loyalty_programs p on p.establishment_id=m.establishment_id
  join public.butcher_profiles b on b.id=m.establishment_id
  left join public.loyalty_automation_settings s on s.establishment_id=m.establishment_id
  join lateral(select * from public.loyalty_program_versions x where x.program_id=p.id order by x.version_number desc limit 1)v on true
  where m.id=p_membership_id
$$;
