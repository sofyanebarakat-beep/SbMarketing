-- Super admin for butcher.sbmarketing.fr: read/manage every butcher's data.
-- Uses the same admin identity as the rest of the project (agency e-mail in the JWT).
-- Safe to run more than once.

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select coalesce(lower(auth.jwt() ->> 'email') = 'sofyanebarakat@gmail.com', false)
$$;
revoke all on function public.is_platform_admin() from public;
grant execute on function public.is_platform_admin() to authenticated;

-- Website orders placed from the "Mon site" wizard
create table if not exists public.website_orders (
  id uuid primary key default gen_random_uuid(),
  butcher_id uuid not null default auth.uid() references public.butcher_profiles(id) on delete cascade,
  has_site boolean not null,
  site_url text check (site_url is null or char_length(site_url) <= 300),
  package text not null check (package in ('integration','essential','signature')),
  template text check (template is null or char_length(template) <= 40),
  maintenance text not null check (maintenance in ('none','monthly')),
  price_once numeric(10,2) not null default 0,
  price_monthly numeric(10,2) not null default 0,
  status text not null default 'nouvelle' check (status in ('nouvelle','en_cours','livree','annulee')),
  admin_note text check (admin_note is null or char_length(admin_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.website_orders enable row level security;
grant select, insert, update on table public.website_orders to authenticated;

-- Prices are fixed server-side so the client cannot choose them
create or replace function public.website_order_defaults()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    new.price_once := case new.package when 'essential' then 249 when 'signature' then 499 else 0 end;
    new.price_monthly := case new.maintenance when 'monthly' then 20 else 0 end;
    if new.package = 'integration' then new.template := null; end if;
    if not public.is_platform_admin() then new.status := 'nouvelle'; new.admin_note := null; end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists website_orders_defaults on public.website_orders;
create trigger website_orders_defaults before insert or update on public.website_orders
  for each row execute procedure public.website_order_defaults();

drop policy if exists "Butchers place own website orders" on public.website_orders;
create policy "Butchers place own website orders" on public.website_orders for insert to authenticated
  with check ((select auth.uid()) = butcher_id);
drop policy if exists "Butchers read own website orders" on public.website_orders;
create policy "Butchers read own website orders" on public.website_orders for select to authenticated
  using ((select auth.uid()) = butcher_id or public.is_platform_admin());
drop policy if exists "Admin updates website orders" on public.website_orders;
create policy "Admin updates website orders" on public.website_orders for update to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- Read access to every butcher table for the admin
do $$
declare t text;
begin
  foreach t in array array[
    'butcher_profiles','butcher_products','butcher_catalogues','butcher_promotions',
    'loyalty_programs','loyalty_program_versions','loyalty_memberships','loyalty_visits',
    'loyalty_rewards','loyalty_point_transactions','loyalty_scan_events','loyalty_audit_logs','loyalty_consents'
  ] loop
    if to_regclass('public.'||t) is not null then
      execute format('grant select on table public.%I to authenticated', t);
      execute format('drop policy if exists "Platform admin reads all" on public.%I', t);
      execute format('create policy "Platform admin reads all" on public.%I for select to authenticated using (public.is_platform_admin())', t);
    end if;
  end loop;
end $$;

-- Admin may publish / unpublish a butcher's public page
drop policy if exists "Platform admin updates profiles" on public.butcher_profiles;
create policy "Platform admin updates profiles" on public.butcher_profiles for update to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- Overview numbers (and account e-mails, which live in auth.users)
create or replace function public.admin_butcher_overview()
returns jsonb
language plpgsql
stable
security definer set search_path = public
as $$
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'butchers', (select count(*) from butcher_profiles),
    'published', (select count(*) from butcher_profiles where published),
    'programs_active', (select count(*) from loyalty_programs where status::text = 'active'),
    'members', (select count(*) from loyalty_memberships where not is_test),
    'visits_30d', (select count(*) from loyalty_visits where not is_test and requested_at > now() - interval '30 days'),
    'visits_pending', (select count(*) from loyalty_visits where not is_test and status::text = 'pending'),
    'rewards_available', (select count(*) from loyalty_rewards where not is_test and status::text = 'available'),
    'products', (select count(*) from butcher_products),
    'catalogues', (select count(*) from butcher_catalogues),
    'orders_new', (select count(*) from website_orders where status = 'nouvelle'),
    'leads_new', (select count(*) from butcher_leads where status = 'new'),
    'emails', (select coalesce(jsonb_object_agg(p.id, u.email), '{}'::jsonb) from butcher_profiles p join auth.users u on u.id = p.id)
  );
end;
$$;
revoke all on function public.admin_butcher_overview() from public;
grant execute on function public.admin_butcher_overview() to authenticated;

notify pgrst, 'reload schema';
