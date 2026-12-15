-- Undoes 20261223090000_google_own_shop.sql. Run it before the rollback of step 8.
create or replace function public._is_admin_view()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.client_admin_view_sessions where session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid)
$$;

notify pgrst, 'reload schema';
