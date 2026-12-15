-- Stamup · Google Business Profile, step 5: "Ouvrir l'espace" respects the shop's choice to share with Stamup.
-- That button signs the Super Admin in as the shop. The dashboard marks this session before it reads anything; from then on
-- the database hides reviews and statistics from it unless the shop agreed, and refuses to give the agreement in its place.
-- Limit: the mark comes from the Stamup dashboard. It protects against seeing this data by using Stamup, not against
-- somebody who has full access to the database. Safe to run more than once.
-- Undo: supabase/rollback/20261219090000_google_admin_view.down.sql (before the one of step 4).

create table if not exists public.client_admin_view_sessions (
  session_id uuid primary key,
  client_id uuid not null references public.butcher_profiles(id) on delete cascade,
  opened_at timestamptz not null default now()
);
create index if not exists client_admin_view_sessions_client on public.client_admin_view_sessions (client_id);
alter table public.client_admin_view_sessions enable row level security; -- no policy: nobody reads or changes it through the API
revoke all on public.client_admin_view_sessions from public, anon, authenticated, service_role;

-- Can only restrict the session that calls it, and cannot be undone by it.
create or replace function public.mark_admin_view()
returns void language plpgsql security definer set search_path = public as $$
declare v_session uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
begin
  if auth.uid() is null or v_session is null then raise exception 'auth_required'; end if;
  insert into public.client_admin_view_sessions (session_id, client_id) values (v_session, auth.uid()) on conflict (session_id) do nothing;
end $$;

create or replace function public._is_admin_view()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.client_admin_view_sessions where session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid)
$$;

-- May this session read the Google reviews and statistics of its own shop?
create or replace function public._google_may_read()
returns boolean language sql stable security definer set search_path = public as $$
  select not public._is_admin_view()
    or exists (select 1 from public.client_google_connections where client_id = auth.uid() and share_with_stamup)
$$;

do $$
declare t text;
begin
  foreach t in array array['client_google_reviews','client_google_metrics_daily','client_google_reputation_snapshots'] loop
    execute format('drop policy if exists "google_client_select" on public.%I', t);
    execute format('create policy "google_client_select" on public.%I for select to authenticated using (
      client_id = (select auth.uid()) and (select public.client_has_feature((select auth.uid()), ''google_reviews'')) and (select public._google_may_read()))', t);
  end loop;
end $$;

create or replace function public.save_my_google_sharing(p_share boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_client uuid := public._google_require_client();
begin
  if public._is_admin_view() then raise exception 'admin_view'; end if;
  update public.client_google_connections set share_with_stamup = coalesce(p_share, false), share_updated_at = now(), updated_at = now()
  where client_id = v_client;
  if not found then raise exception 'google_not_connected'; end if;
  insert into public.loyalty_audit_logs (establishment_id, actor_id, event_type, metadata)
  values (v_client, v_client, 'google_sharing_updated', jsonb_build_object('share', coalesce(p_share, false)));
  return jsonb_build_object('ok', true, 'share_with_stamup', coalesce(p_share, false));
end $$;

revoke all on function public.mark_admin_view(), public._is_admin_view(), public._google_may_read(), public.save_my_google_sharing(boolean) from public, anon;
grant execute on function public.mark_admin_view(), public._is_admin_view(), public._google_may_read(), public.save_my_google_sharing(boolean) to authenticated;

notify pgrst, 'reload schema';
