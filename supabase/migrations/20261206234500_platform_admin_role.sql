-- Keep the existing founder account and support a durable Supabase app role.
create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select coalesce(
    lower(auth.jwt() ->> 'email') = 'sofyanebarakat@gmail.com'
    or lower(auth.jwt() -> 'app_metadata' ->> 'role') in ('platform_admin','super_admin'),
    false
  ) or exists (
    select 1 from auth.users u
    where u.id = auth.uid()
      and (lower(u.email) = 'sofyanebarakat@gmail.com'
        or lower(u.raw_app_meta_data ->> 'role') in ('platform_admin','super_admin'))
  )
$$;

revoke all on function public.is_platform_admin() from public;
grant execute on function public.is_platform_admin() to authenticated;
notify pgrst, 'reload schema';
