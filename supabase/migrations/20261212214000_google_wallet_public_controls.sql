-- Public availability flag and basic anti-abuse counters for pass issuance.
alter table public.loyalty_wallet_passes add column if not exists last_issued_at timestamptz;
alter table public.loyalty_wallet_passes add column if not exists issued_count integer not null default 0;

create or replace function public.get_public_loyalty_program(p_public_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('public_token',p.public_token,'status',p.status,'name',p.name,
    'business_name',b.business_name,'logo_url',b.image_url,'city',b.city,
    'card_logo_url',b.logo_url,'primary_color',p.primary_color,'card_design',p.card_design,
    'location_required',p.location_required and b.latitude is not null and b.longitude is not null,
    'welcome_bonus_points',p.welcome_bonus_points,
    'points_required',v.points_required,'reward_type',v.reward_type,
    'reward_value',v.reward_value,'reward_description',v.reward_description,'terms',v.terms,
    'extra_rewards',v.extra_rewards,'referral_enabled',p.referral_enabled,
    'wallet_enabled',coalesce(w.enabled,true))
  from public.loyalty_programs p join public.butcher_profiles b on b.id=p.establishment_id
  left join public.loyalty_wallet_settings w on w.establishment_id=p.establishment_id
  join lateral (select * from public.loyalty_program_versions x where x.program_id=p.id order by x.version_number desc limit 1) v on true
  where p.public_token=p_public_token and p.status in ('active','suspended')
$$;

grant execute on function public.get_public_loyalty_program(text) to anon,authenticated;
notify pgrst,'reload schema';
