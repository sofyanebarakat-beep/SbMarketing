-- The shop only asks for its card; the platform admin prepares it (logo, colour, offer) and publishes it.
-- Requires 20261206233000_loyalty_card_design_requests.sql. Safe to run more than once.

alter table public.loyalty_programs add column if not exists primary_color text
  check (primary_color is null or primary_color ~ '^#[0-9A-Fa-f]{6}$');
alter table public.loyalty_card_design_requests add column if not exists notified_at timestamptz;

-- Shops can send a request but not change its follow-up. Server code (no signed-in user) is not restricted.
create or replace function public.protect_loyalty_design_admin_fields()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is not null and not public.is_platform_admin() then
    new.establishment_id := auth.uid();
    new.status := 'submitted';
    new.submitted_at := now();
    new.admin_notes := case when tg_op='UPDATE' then old.admin_notes else null end;
    new.notified_at := case when tg_op='UPDATE' then old.notified_at else null end;
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.admin_save_loyalty_card(
  p_establishment_id uuid,
  p_name text,
  p_points_required integer,
  p_reward_type public.loyalty_reward_type,
  p_reward_value numeric,
  p_reward_description text,
  p_terms text,
  p_primary_color text,
  p_logo_url text,
  p_validation_mode public.loyalty_validation_mode,
  p_publish boolean default false
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_program public.loyalty_programs; v_last public.loyalty_program_versions; v_terms text := nullif(trim(p_terms),'');
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.butcher_profiles where id = p_establishment_id) then raise exception 'shop_not_found'; end if;
  if p_points_required is null or p_points_required not in (5,8,10,12,15) then raise exception 'invalid_points_required'; end if;
  if p_logo_url is not null and p_logo_url !~ '^https://' then raise exception 'invalid_logo_url'; end if;

  insert into public.loyalty_programs (establishment_id,name,status,validation_mode,primary_color)
  values (p_establishment_id,trim(p_name),'configuring',p_validation_mode,p_primary_color)
  on conflict (establishment_id) do update set name=excluded.name,validation_mode=excluded.validation_mode,
    primary_color=excluded.primary_color,updated_at=now(),
    status=case when loyalty_programs.status='not_activated' then 'configuring' else loyalty_programs.status end
  returning * into v_program;

  -- A new version is only needed when the offer itself changes.
  select * into v_last from public.loyalty_program_versions where program_id=v_program.id order by version_number desc limit 1;
  if v_last.id is null or (v_last.points_required,v_last.reward_type,v_last.reward_value,v_last.reward_description,v_last.terms)
     is distinct from (p_points_required,p_reward_type,p_reward_value::numeric(10,2),trim(p_reward_description),v_terms) then
    insert into public.loyalty_program_versions(program_id,version_number,points_required,reward_type,reward_value,reward_description,terms,effective_from)
    values(v_program.id,coalesce(v_last.version_number,0)+1,p_points_required,p_reward_type,p_reward_value,trim(p_reward_description),v_terms,now());
  end if;

  update public.butcher_profiles set logo_url=p_logo_url where id=p_establishment_id and logo_url is distinct from p_logo_url;

  if p_publish then
    update public.loyalty_programs set status='active',activated_at=coalesce(activated_at,now()) where id=v_program.id returning * into v_program;
  end if;
  update public.loyalty_card_design_requests set status=case when p_publish then 'ready' else 'in_progress' end
    where establishment_id=p_establishment_id;

  insert into public.loyalty_audit_logs(establishment_id,actor_id,event_type,entity_reference,metadata)
  values(p_establishment_id,auth.uid(),case when p_publish then 'admin_card_published' else 'admin_card_saved' end,v_program.id::text,
    jsonb_build_object('status',v_program.status,'validation_mode',v_program.validation_mode));
  return jsonb_build_object('id',v_program.id,'status',v_program.status,'public_token',v_program.public_token);
end $$;
revoke all on function public.admin_save_loyalty_card(uuid,text,integer,public.loyalty_reward_type,numeric,text,text,text,text,public.loyalty_validation_mode,boolean) from public, anon;
grant execute on function public.admin_save_loyalty_card(uuid,text,integer,public.loyalty_reward_type,numeric,text,text,text,text,public.loyalty_validation_mode,boolean) to authenticated;

-- Adds the card logo and colour; logo_url keeps returning the shop photo for the butcher site.
create or replace function public.get_public_loyalty_program(p_public_token text)
returns jsonb language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('public_token',p.public_token,'status',p.status,'name',p.name,
    'business_name',b.business_name,'logo_url',b.image_url,'city',b.city,
    'card_logo_url',b.logo_url,'primary_color',p.primary_color,
    'points_required',v.points_required,'reward_type',v.reward_type,
    'reward_value',v.reward_value,'reward_description',v.reward_description,'terms',v.terms)
  from public.loyalty_programs p join public.butcher_profiles b on b.id=p.establishment_id
  join lateral (select * from public.loyalty_program_versions x where x.program_id=p.id order by x.version_number desc limit 1) v on true
  where p.public_token=p_public_token and p.status in ('active','suspended')
$$;

notify pgrst, 'reload schema';
