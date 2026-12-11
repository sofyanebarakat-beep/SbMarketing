-- Shops customise their own loyalty card at any time: stamps, reward, logo and colours.
-- Changes to a card already online apply at once (a new programme version is created).

-- 1. Any number of stamps between 3 and 20 (was 5, 8, 10, 12 or 15 only).
alter table public.loyalty_program_versions drop constraint if exists loyalty_program_versions_points_required_check;
alter table public.loyalty_program_versions add constraint loyalty_program_versions_points_required_check
  check (points_required between 3 and 20);

do $$
declare f record;
begin
  for f in select p.oid from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname = 'public' and p.prokind = 'f' and pg_get_functiondef(p.oid) like '%not in (5,8,10,12,15)%'
  loop
    execute replace(pg_get_functiondef(f.oid), 'not in (5,8,10,12,15)', 'not between 3 and 20');
  end loop;
end $$;

-- 2. The shop's own save: offer, name, colour, logo and a few design choices.
create or replace function public.merchant_save_loyalty_card(
  p_name text,
  p_points_required integer,
  p_reward_type public.loyalty_reward_type,
  p_reward_value numeric,
  p_reward_description text,
  p_terms text,
  p_primary_color text,
  p_logo_url text,
  p_design jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_program public.loyalty_programs;
  v_last public.loyalty_program_versions;
  v_terms text := nullif(trim(p_terms), '');
  v_color text := nullif(trim(p_primary_color), '');
  v_design jsonb;
  v_new_version boolean := false;
begin
  if v_user is null or not exists (select 1 from public.butcher_profiles where id = v_user) then
    raise exception 'merchant_auth_required' using errcode = '42501';
  end if;
  if p_points_required is null or p_points_required not between 3 and 20 then raise exception 'invalid_points_required'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 120 then raise exception 'invalid_name'; end if;
  if v_color is not null and v_color !~ '^#[0-9a-fA-F]{6}$' then raise exception 'invalid_color'; end if;
  if p_logo_url is not null and p_logo_url !~ '^https://' then raise exception 'invalid_logo_url'; end if;

  -- Only these design keys are set by the shop; the rest stays as SB Marketing set it.
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) into v_design
  from jsonb_each(public._loyalty_clean_design(p_design)) e(k, v)
  where k in ('stamp_icon', 'reward_icon', 'accent_color', 'background', 'gradient_to');

  insert into public.loyalty_programs (establishment_id, name, status, primary_color, card_design)
  values (v_user, trim(p_name), 'configuring', v_color, v_design)
  on conflict (establishment_id) do update set
    name = excluded.name,
    primary_color = excluded.primary_color,
    card_design = public._loyalty_clean_design(
      (coalesce(loyalty_programs.card_design, '{}'::jsonb) - 'stamp_icon' - 'reward_icon' - 'accent_color' - 'background' - 'gradient_to') || v_design),
    status = case when loyalty_programs.status = 'not_activated' then 'configuring' else loyalty_programs.status end,
    updated_at = now()
  returning * into v_program;

  select * into v_last from public.loyalty_program_versions where program_id = v_program.id order by version_number desc limit 1;
  if v_last.id is null or (v_last.points_required, v_last.reward_type, v_last.reward_value, v_last.reward_description, v_last.terms)
     is distinct from (p_points_required, p_reward_type, p_reward_value::numeric(10,2), trim(p_reward_description), v_terms) then
    insert into public.loyalty_program_versions (program_id, version_number, points_required, reward_type, reward_value, reward_description, terms, effective_from)
    values (v_program.id, coalesce(v_last.version_number, 0) + 1, p_points_required, p_reward_type, p_reward_value, trim(p_reward_description), v_terms, now());
    v_new_version := true;
  end if;

  update public.butcher_profiles set logo_url = p_logo_url where id = v_user and logo_url is distinct from p_logo_url;

  insert into public.loyalty_audit_logs (establishment_id, actor_id, event_type, entity_reference, metadata)
  values (v_user, v_user, 'merchant_card_saved', v_program.id::text,
    jsonb_build_object('status', v_program.status, 'new_version', v_new_version, 'points_required', p_points_required));

  return jsonb_build_object('id', v_program.id, 'status', v_program.status, 'public_token', v_program.public_token, 'new_version', v_new_version);
end $$;

revoke all on function public.merchant_save_loyalty_card(text, integer, public.loyalty_reward_type, numeric, text, text, text, text, jsonb) from public, anon;
grant execute on function public.merchant_save_loyalty_card(text, integer, public.loyalty_reward_type, numeric, text, text, text, text, jsonb) to authenticated;
