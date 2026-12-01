-- Full butcher profile (filled by the super admin) for local SEO:
-- contact, social links, offer, photos, geo, SEO title/description and FAQ.
alter table public.butcher_profiles
  add column if not exists email text,
  add column if not exists social_links jsonb not null default '{}'::jsonb,
  add column if not exists specialties text[] not null default '{}',
  add column if not exists services text[] not null default '{}',
  add column if not exists certifications text[] not null default '{}',
  add column if not exists payment_methods text[] not null default '{}',
  add column if not exists areas_served text[] not null default '{}',
  add column if not exists gallery jsonb not null default '[]'::jsonb,
  add column if not exists google_maps_url text,
  add column if not exists latitude numeric,
  add column if not exists longitude numeric,
  add column if not exists price_range text,
  add column if not exists seo_title text,
  add column if not exists seo_description text,
  add column if not exists faq jsonb not null default '[]'::jsonb;

create or replace function public.get_public_butcher_directory(p_city_slug text default null, p_postal_code text default null, p_butcher_slug text default null)
returns jsonb language sql stable security definer set search_path to 'public'
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'updated_at', p.updated_at, 'business_name', p.business_name, 'category', p.category,
    'city', p.city, 'city_slug', public.butcher_city_slug(p.city), 'postal_code', p.postal_code,
    'address', p.address, 'phone', p.phone, 'description', p.description, 'slug', p.slug,
    'opening_hours', p.opening_hours, 'image_url', p.image_url, 'website', p.website,
    'logo_url', p.logo_url, 'email', p.email, 'social_links', p.social_links,
    'specialties', p.specialties, 'services', p.services, 'certifications', p.certifications,
    'payment_methods', p.payment_methods, 'areas_served', p.areas_served, 'gallery', p.gallery,
    'google_maps_url', p.google_maps_url, 'latitude', p.latitude, 'longitude', p.longitude,
    'price_range', p.price_range, 'seo_title', p.seo_title, 'seo_description', p.seo_description, 'faq', p.faq,
    'products', coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'description',x.description,'price',x.price,'image_url',x.image_url) order by x.name) from public.butcher_products x where x.butcher_id=p.id and x.active), '[]'::jsonb),
    'promotions', coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'title',o.title,'description',o.description,'price',o.price,'starts_at',o.starts_at,'ends_at',o.ends_at) order by o.ends_at nulls last) from public.butcher_promotions o where o.butcher_id=p.id and o.active and (o.starts_at is null or o.starts_at<=now()) and (o.ends_at is null or o.ends_at>now())), '[]'::jsonb)
  ) order by p.business_name), '[]'::jsonb)
  from public.butcher_profiles p
  where p.published and public.butcher_city_slug(p.city) is not null
    and (p_city_slug is null or public.butcher_city_slug(p.city)=p_city_slug)
    and (p_postal_code is null or p.postal_code=p_postal_code)
    and (p_butcher_slug is null or p.slug=p_butcher_slug)
$function$;
