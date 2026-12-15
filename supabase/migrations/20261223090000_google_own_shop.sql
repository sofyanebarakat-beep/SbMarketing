-- Stamup · Google Business Profile, step 9: a shop that belongs to the Super Admin's own account.
-- "Ouvrir l'espace" then shows that person their own data, so there is nobody else's agreement to ask for.
-- Every other shop keeps the rule of step 5: the opened session is signed in as the shop, which is not a Super Admin.
-- Undo: supabase/rollback/20261223090000_google_own_shop.down.sql (before the one of step 8).
create or replace function public._is_admin_view()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.client_admin_view_sessions where session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid)
    and not public.is_platform_admin()
$$;

notify pgrst, 'reload schema';
