-- Undoes 20261221090000_google_admin_choice.sql. Run it before the rollback of step 6.
create or replace function public.admin_save_google_location(p_client_id uuid, p_location_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if not public.is_platform_admin() then raise exception 'Forbidden'; end if;
  perform 1 from public.client_google_connections where client_id = p_client_id and connected_by_stamup and status = 'connected' for update;
  if not found then raise exception 'not_managed_by_stamup'; end if;
  if not public.client_has_feature(p_client_id, 'google_reviews') then raise exception 'feature_not_enabled'; end if;
  select google_location_name into v_name from public.client_google_locations where id = p_location_id and client_id = p_client_id;
  if v_name is null then raise exception 'location_not_found'; end if;
  perform pg_advisory_xact_lock(hashtextextended('google_location:' || v_name, 0)); -- two shops at the same moment
  if exists (select 1 from public.client_google_locations where google_location_name = v_name and client_id <> p_client_id and is_selected) then
    raise exception 'location_already_used';
  end if;
  return public._google_choose_locations(p_client_id, auth.uid(), array[p_location_id], p_location_id);
end $$;

create or replace function public.save_my_google_locations(p_selected uuid[], p_primary uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_client uuid := public._google_require_client();
begin
  perform 1 from public.client_google_connections where client_id = v_client for update;
  if exists (select 1 from public.client_google_connections where client_id = v_client and connected_by_stamup) then raise exception 'managed_by_stamup'; end if;
  return public._google_choose_locations(v_client, v_client, p_selected, p_primary);
end $$;

drop function if exists public._google_check_location_free(uuid, uuid[]);
notify pgrst, 'reload schema';
