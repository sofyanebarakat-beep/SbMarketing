-- Merchants configure their reward; technical validation settings belong to
-- the platform administrator and must not be overwritten by later edits.
create or replace function public.save_my_loyalty_program_draft(
  p_name text,
  p_points_required integer,
  p_reward_type public.loyalty_reward_type,
  p_reward_value numeric,
  p_reward_description text,
  p_terms text,
  p_validation_mode public.loyalty_validation_mode default 'automatic',
  p_geofence_radius integer default 100
) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_user uuid := auth.uid(); v_program public.loyalty_programs; v_version integer;
begin
  if v_user is null or not exists (select 1 from public.butcher_profiles where id = v_user) then raise exception 'merchant_auth_required'; end if;
  if p_points_required not in (5,8,10,12,15) then raise exception 'invalid_points_required'; end if;
  insert into public.loyalty_programs (establishment_id,name,status,validation_mode,geofence_radius)
  values (v_user,trim(p_name),'configuring',coalesce(p_validation_mode,'automatic'),coalesce(p_geofence_radius,100))
  on conflict (establishment_id) do update set name=excluded.name,
    status=case when loyalty_programs.status in ('active','suspended') then loyalty_programs.status else 'configuring' end,
    updated_at=now()
  returning * into v_program;
  select coalesce(max(version_number),0)+1 into v_version from public.loyalty_program_versions where program_id=v_program.id;
  insert into public.loyalty_program_versions(program_id,version_number,points_required,reward_type,reward_value,reward_description,terms,effective_from)
  values(v_program.id,v_version,p_points_required,p_reward_type,p_reward_value,trim(p_reward_description),nullif(trim(p_terms),''),now());
  insert into public.loyalty_audit_logs(establishment_id,actor_id,event_type,entity_reference,metadata)
  values(v_user,v_user,'programme_draft_saved',v_program.id::text,jsonb_build_object('version',v_version));
  return jsonb_build_object('id',v_program.id,'public_token',v_program.public_token,'status',v_program.status,'version',v_version);
end $$;

create or replace function public.admin_update_loyalty_settings(
  p_program_id uuid,
  p_validation_mode public.loyalty_validation_mode,
  p_geofence_radius integer,
  p_location_accuracy_threshold integer,
  p_status public.loyalty_program_status
) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_program public.loyalty_programs;
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_geofence_radius not between 50 and 2000 then raise exception 'invalid_geofence_radius'; end if;
  if p_location_accuracy_threshold not between 20 and 2000 then raise exception 'invalid_accuracy_threshold'; end if;
  if p_status = 'not_activated' then raise exception 'invalid_program_status'; end if;

  update public.loyalty_programs
  set validation_mode = p_validation_mode,
      geofence_radius = p_geofence_radius,
      location_accuracy_threshold = p_location_accuracy_threshold,
      status = p_status,
      activated_at = case when p_status = 'active' then coalesce(activated_at, now()) else activated_at end,
      updated_at = now()
  where id = p_program_id
  returning * into v_program;

  if v_program.id is null then raise exception 'programme_not_found'; end if;

  insert into public.loyalty_audit_logs(establishment_id,actor_id,event_type,entity_reference,metadata)
  values(v_program.establishment_id,auth.uid(),'admin_settings_updated',v_program.id::text,
    jsonb_build_object('validation_mode',v_program.validation_mode,'geofence_radius',v_program.geofence_radius,
      'location_accuracy_threshold',v_program.location_accuracy_threshold,'status',v_program.status));

  return jsonb_build_object('id',v_program.id,'status',v_program.status,'validation_mode',v_program.validation_mode,
    'geofence_radius',v_program.geofence_radius,'location_accuracy_threshold',v_program.location_accuracy_threshold);
end $$;

revoke all on function public.admin_update_loyalty_settings(uuid,public.loyalty_validation_mode,integer,integer,public.loyalty_program_status) from public;
grant execute on function public.admin_update_loyalty_settings(uuid,public.loyalty_validation_mode,integer,integer,public.loyalty_program_status) to authenticated;

notify pgrst, 'reload schema';
