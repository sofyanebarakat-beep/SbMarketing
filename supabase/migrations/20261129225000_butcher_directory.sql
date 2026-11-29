alter table public.butcher_profiles
  add column if not exists postal_code text,
  add column if not exists address text,
  add column if not exists phone text,
  add column if not exists description text,
  add column if not exists slug text,
  add column if not exists published boolean not null default false,
  add column if not exists opening_hours jsonb not null default '[]'::jsonb,
  add column if not exists image_url text,
  add column if not exists website text;

create or replace function public.butcher_city_slug(value text)
returns text language sql immutable parallel safe as $$
  select case lower(trim(value)) when 'nice' then 'nice' when 'le mans' then 'le-mans' else null end
$$;

create or replace function public.butcher_slugify(value text)
returns text language sql immutable parallel safe as $$
  select trim(both '-' from regexp_replace(lower(translate(coalesce(value,''), 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿœ', 'aaaaaaceeeeiiiinooooouuuuyyo')), '[^a-z0-9]+', '-', 'g'))
$$;

create or replace function public.prepare_butcher_profile()
returns trigger language plpgsql set search_path = public as $$
begin
  new.business_name := trim(new.business_name);
  new.city := case lower(trim(new.city)) when 'nice' then 'Nice' when 'le mans' then 'Le Mans' else trim(new.city) end;
  new.postal_code := nullif(trim(new.postal_code), '');
  new.address := nullif(trim(new.address), '');
  new.slug := coalesce(nullif(public.butcher_slugify(new.slug), ''), public.butcher_slugify(new.business_name));
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists prepare_butcher_profile on public.butcher_profiles;
create trigger prepare_butcher_profile before insert or update on public.butcher_profiles
for each row execute function public.prepare_butcher_profile();

create unique index if not exists butcher_profiles_city_slug_key
  on public.butcher_profiles (lower(city), slug) where slug is not null;
create index if not exists butcher_profiles_public_directory_idx
  on public.butcher_profiles (published, city, postal_code);

alter table public.butcher_profiles drop constraint if exists butcher_profiles_supported_location;
alter table public.butcher_profiles add constraint butcher_profiles_supported_location check (
  postal_code is null or
  (city = 'Nice' and postal_code in ('06000','06100','06200','06300')) or
  (city = 'Le Mans' and postal_code in ('72000','72100'))
);
alter table public.butcher_profiles drop constraint if exists butcher_profiles_publishable;
alter table public.butcher_profiles add constraint butcher_profiles_publishable check (
  not published or (public.butcher_city_slug(city) is not null and postal_code is not null and address is not null and slug is not null)
);

create table if not exists public.butcher_products (
  id uuid primary key default gen_random_uuid(), butcher_id uuid not null references public.butcher_profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 120), description text,
  price numeric(10,2) check (price is null or price >= 0), image_url text,
  active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.butcher_promotions (
  id uuid primary key default gen_random_uuid(), butcher_id uuid not null references public.butcher_profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 120), description text,
  price numeric(10,2) check (price is null or price >= 0), starts_at timestamptz, ends_at timestamptz,
  active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

alter table public.butcher_products enable row level security;
alter table public.butcher_promotions enable row level security;
grant select, insert, update, delete on public.butcher_products, public.butcher_promotions to authenticated;
grant select on public.butcher_profiles, public.butcher_products, public.butcher_promotions to anon;

drop policy if exists "Public can read published profiles" on public.butcher_profiles;
create policy "Public can read published profiles" on public.butcher_profiles for select to anon using (published);
drop policy if exists "Owners manage products" on public.butcher_products;
create policy "Owners manage products" on public.butcher_products for all to authenticated using ((select auth.uid()) = butcher_id) with check ((select auth.uid()) = butcher_id);
drop policy if exists "Public reads active products" on public.butcher_products;
create policy "Public reads active products" on public.butcher_products for select to anon using (active and exists (select 1 from public.butcher_profiles p where p.id = butcher_id and p.published));
drop policy if exists "Owners manage promotions" on public.butcher_promotions;
create policy "Owners manage promotions" on public.butcher_promotions for all to authenticated using ((select auth.uid()) = butcher_id) with check ((select auth.uid()) = butcher_id);
drop policy if exists "Public reads active promotions" on public.butcher_promotions;
create policy "Public reads active promotions" on public.butcher_promotions for select to anon using (active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()) and exists (select 1 from public.butcher_profiles p where p.id = butcher_id and p.published));

create or replace function public.get_public_butcher_directory(p_city_slug text default null, p_postal_code text default null, p_butcher_slug text default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'updated_at', p.updated_at, 'business_name', p.business_name, 'category', p.category,
    'city', p.city, 'city_slug', public.butcher_city_slug(p.city), 'postal_code', p.postal_code,
    'address', p.address, 'phone', p.phone, 'description', p.description, 'slug', p.slug,
    'opening_hours', p.opening_hours, 'image_url', p.image_url, 'website', p.website,
    'products', coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'description',x.description,'price',x.price,'image_url',x.image_url) order by x.name) from public.butcher_products x where x.butcher_id=p.id and x.active), '[]'::jsonb),
    'promotions', coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'title',o.title,'description',o.description,'price',o.price,'starts_at',o.starts_at,'ends_at',o.ends_at) order by o.ends_at nulls last) from public.butcher_promotions o where o.butcher_id=p.id and o.active and (o.starts_at is null or o.starts_at<=now()) and (o.ends_at is null or o.ends_at>now())), '[]'::jsonb)
  ) order by p.business_name), '[]'::jsonb)
  from public.butcher_profiles p
  where p.published and public.butcher_city_slug(p.city) is not null
    and (p_city_slug is null or public.butcher_city_slug(p.city)=p_city_slug)
    and (p_postal_code is null or p.postal_code=p_postal_code)
    and (p_butcher_slug is null or p.slug=p_butcher_slug)
$$;
revoke all on function public.get_public_butcher_directory(text,text,text) from public;
grant execute on function public.get_public_butcher_directory(text,text,text) to anon, authenticated;

create or replace function public.handle_new_butcher_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.butcher_profiles (id,business_name,category,city,postal_code,address)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data->>'business_name'),''),'Boucherie'),
    case when new.raw_user_meta_data->>'category' in ('Boucherie halal','Boucherie traditionnelle','Charcuterie','Volailles') then new.raw_user_meta_data->>'category' else 'Boucherie traditionnelle' end,
    coalesce(nullif(trim(new.raw_user_meta_data->>'city'),''),'À compléter'), nullif(trim(new.raw_user_meta_data->>'postal_code'),''), nullif(trim(new.raw_user_meta_data->>'address'),''))
  on conflict (id) do nothing; return new;
end; $$;

notify pgrst, 'reload schema';
