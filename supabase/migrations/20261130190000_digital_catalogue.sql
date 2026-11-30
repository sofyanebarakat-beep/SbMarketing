-- Catalogue digital: products (category/unit), catalogues, photo storage and public read functions.
-- Safe to run more than once.

-- 1. Products: category and unit
alter table public.butcher_products
  add column if not exists category text,
  add column if not exists unit text,
  add column if not exists sort_order integer not null default 0;

-- 2. Catalogues
create table if not exists public.butcher_catalogues (
  id uuid primary key default gen_random_uuid(),
  butcher_id uuid not null references public.butcher_profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 120),
  subtitle text check (subtitle is null or char_length(subtitle) <= 160),
  validity text check (validity is null or char_length(validity) <= 120),
  theme text not null default 'bordeaux' check (theme in ('bordeaux','noir','foret')),
  cover_image_url text,
  product_ids uuid[] not null default '{}',
  status text not null default 'draft' check (status in ('draft','published')),
  public_token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists butcher_catalogues_owner_idx on public.butcher_catalogues (butcher_id, updated_at desc);

alter table public.butcher_catalogues enable row level security;
grant select, insert, update, delete on public.butcher_catalogues to authenticated;

drop policy if exists "Owners manage catalogues" on public.butcher_catalogues;
create policy "Owners manage catalogues" on public.butcher_catalogues for all to authenticated
  using ((select auth.uid()) = butcher_id) with check ((select auth.uid()) = butcher_id);

create or replace function public.touch_butcher_catalogue()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.status = 'published' then
    if tg_op = 'INSERT' then new.published_at := now();
    elsif old.status <> 'published' then new.published_at := now();
    end if;
  end if;
  return new;
end $$;
drop trigger if exists touch_butcher_catalogue on public.butcher_catalogues;
create trigger touch_butcher_catalogue before insert or update on public.butcher_catalogues
  for each row execute function public.touch_butcher_catalogue();

-- 3. Photo storage: public bucket, each butcher writes only in the folder named after their user id
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('butcher-media', 'butcher-media', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Butchers read own media" on storage.objects;
create policy "Butchers read own media" on storage.objects for select to authenticated
  using (bucket_id = 'butcher-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Butchers upload own media" on storage.objects;
create policy "Butchers upload own media" on storage.objects for insert to authenticated
  with check (bucket_id = 'butcher-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Butchers update own media" on storage.objects;
create policy "Butchers update own media" on storage.objects for update to authenticated
  using (bucket_id = 'butcher-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Butchers delete own media" on storage.objects;
create policy "Butchers delete own media" on storage.objects for delete to authenticated
  using (bucket_id = 'butcher-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 4. Public read: one catalogue (reader page) and the list for a shop profile
create or replace function public.get_public_catalogue(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'title', c.title, 'subtitle', c.subtitle, 'validity', c.validity, 'theme', c.theme,
    'cover_image_url', c.cover_image_url, 'public_token', c.public_token, 'published_at', c.published_at,
    'shop', jsonb_build_object('business_name', b.business_name, 'address', b.address, 'postal_code', b.postal_code,
      'city', b.city, 'phone', b.phone, 'website', b.website, 'image_url', b.image_url, 'slug', b.slug,
      'city_slug', public.butcher_city_slug(b.city), 'published', b.published),
    'products', coalesce((select jsonb_agg(jsonb_build_object('name', p.name, 'description', p.description, 'price', p.price,
        'unit', p.unit, 'category', p.category, 'image_url', p.image_url) order by u.ord)
      from unnest(c.product_ids) with ordinality u(pid, ord)
      join public.butcher_products p on p.id = u.pid and p.butcher_id = c.butcher_id and p.active), '[]'::jsonb)
  )
  from public.butcher_catalogues c join public.butcher_profiles b on b.id = c.butcher_id
  where c.public_token = p_token and c.status = 'published'
$$;

create or replace function public.get_public_catalogues(p_butcher_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'title', c.title, 'subtitle', c.subtitle, 'validity', c.validity, 'theme', c.theme, 'public_token', c.public_token,
    'published_at', c.published_at, 'products_count', cardinality(c.product_ids),
    'cover_image_url', coalesce(c.cover_image_url, (select p.image_url from unnest(c.product_ids) with ordinality u(pid, ord)
       join public.butcher_products p on p.id = u.pid and p.active and p.image_url is not null order by u.ord limit 1))
  ) order by c.published_at desc), '[]'::jsonb)
  from public.butcher_catalogues c
  where c.butcher_id = p_butcher_id and c.status = 'published'
$$;

revoke all on function public.get_public_catalogue(text) from public;
revoke all on function public.get_public_catalogues(uuid) from public;
grant execute on function public.get_public_catalogue(text) to anon, authenticated;
grant execute on function public.get_public_catalogues(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
