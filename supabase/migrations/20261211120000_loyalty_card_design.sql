-- Detailed card customisation, set by SB Marketing (super admin) only:
-- colours, background, stamps, font, shape, logo and tagline are kept in loyalty_programs.card_design.
-- The welcome bonus and the shop news on the card also move to the super admin.
-- Safe to run more than once.

alter table public.loyalty_programs
  add column if not exists card_design jsonb not null default '{}'::jsonb;

-- Keeps only known keys with allowed values, so the public page never receives anything unexpected.
create or replace function public._loyalty_clean_design(p jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb)
  from jsonb_each(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) as e(k, v)
  where (k in ('text_color','accent_color','gradient_to') and jsonb_typeof(v) = 'string' and v #>> '{}' ~ '^#[0-9a-fA-F]{6}$')
     or (k = 'background' and v #>> '{}' in ('solid','gradient','dots','lines'))
     or (k = 'stamp_icon' and v #>> '{}' in ('check','star','heart','coffee','scissors','utensils','paw','flower','smile','bag'))
     or (k = 'reward_icon' and v #>> '{}' in ('gift','star','heart','coffee','trophy','crown'))
     or (k = 'stamp_shape' and v #>> '{}' in ('circle','rounded','square'))
     or (k = 'empty_style' and v #>> '{}' in ('dashed','solid','soft'))
     or (k = 'font' and v #>> '{}' in ('modern','classic','elegant','rounded'))
     or (k = 'corner' and v #>> '{}' in ('round','soft','sharp'))
     or (k = 'header_align' and v #>> '{}' in ('left','center'))
     or (k = 'logo_size' and v #>> '{}' in ('s','m','l'))
     or (k in ('show_business_name','logo_plate') and jsonb_typeof(v) = 'boolean')
     or (k = 'tagline' and jsonb_typeof(v) = 'string' and char_length(v #>> '{}') between 1 and 80)
$$;

create or replace function public.admin_save_loyalty_card_extras(
  p_establishment_id uuid, p_design jsonb, p_welcome_bonus integer, p_news text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_news text := nullif(btrim(coalesce(p_news, '')), ''); v_program public.loyalty_programs;
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_welcome_bonus is null or p_welcome_bonus not between 0 and 3 then raise exception 'invalid_welcome_bonus'; end if;
  if char_length(v_news) > 200 then raise exception 'news_too_long'; end if;
  update public.loyalty_programs set
    card_design = public._loyalty_clean_design(p_design),
    welcome_bonus_points = p_welcome_bonus,
    news_updated_at = case when v_news is null then null when v_news is distinct from news_message then now() else news_updated_at end,
    news_message = v_news,
    updated_at = now()
  where establishment_id = p_establishment_id returning * into v_program;
  if v_program.id is null then raise exception 'programme_not_found'; end if;
  insert into public.loyalty_audit_logs(establishment_id, actor_id, event_type, entity_reference, metadata)
  values (p_establishment_id, auth.uid(), 'admin_card_design_saved', v_program.id::text,
    jsonb_build_object('welcome_bonus', p_welcome_bonus, 'news', v_news is not null));
  return jsonb_build_object('card_design', v_program.card_design);
end $$;
revoke all on function public.admin_save_loyalty_card_extras(uuid, jsonb, integer, text) from public, anon;
grant execute on function public.admin_save_loyalty_card_extras(uuid, jsonb, integer, text) to authenticated;

-- Same as before, plus the card design.
create or replace function public.get_public_loyalty_program(p_public_token text)
returns jsonb language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('public_token',p.public_token,'status',p.status,'name',p.name,
    'business_name',b.business_name,'logo_url',b.image_url,'city',b.city,
    'card_logo_url',b.logo_url,'primary_color',p.primary_color,'card_design',p.card_design,
    'location_required',p.location_required and b.latitude is not null and b.longitude is not null,
    'welcome_bonus_points',p.welcome_bonus_points,
    'points_required',v.points_required,'reward_type',v.reward_type,
    'reward_value',v.reward_value,'reward_description',v.reward_description,'terms',v.terms)
  from public.loyalty_programs p join public.butcher_profiles b on b.id=p.establishment_id
  join lateral (select * from public.loyalty_program_versions x where x.program_id=p.id order by x.version_number desc limit 1) v on true
  where p.public_token=p_public_token and p.status in ('active','suspended')
$$;

notify pgrst, 'reload schema';
