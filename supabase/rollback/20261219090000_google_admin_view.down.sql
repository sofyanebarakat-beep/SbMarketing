-- Undoes 20261219090000_google_admin_view.sql. Run it before the rollback of step 4.
-- Warning: "Ouvrir l'espace" then shows Google reviews and statistics whatever the shop chose.
do $$
declare t text;
begin
  foreach t in array array['client_google_reviews','client_google_metrics_daily','client_google_reputation_snapshots'] loop
    execute format('drop policy if exists "google_client_select" on public.%I', t);
    execute format('create policy "google_client_select" on public.%I for select to authenticated using (
      client_id = (select auth.uid()) and (select public.client_has_feature((select auth.uid()), ''google_reviews'')))', t);
  end loop;
end $$;
create or replace function public.save_my_google_sharing(p_share boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_client uuid := public._google_require_client();
begin
  update public.client_google_connections set share_with_stamup = coalesce(p_share, false), share_updated_at = now(), updated_at = now()
  where client_id = v_client;
  if not found then raise exception 'google_not_connected'; end if;
  insert into public.loyalty_audit_logs (establishment_id, actor_id, event_type, metadata)
  values (v_client, v_client, 'google_sharing_updated', jsonb_build_object('share', coalesce(p_share, false)));
  return jsonb_build_object('ok', true, 'share_with_stamup', coalesce(p_share, false));
end $$;
drop function if exists public._google_may_read();
drop function if exists public._is_admin_view();
drop function if exists public.mark_admin_view();
drop table if exists public.client_admin_view_sessions;
notify pgrst, 'reload schema';
