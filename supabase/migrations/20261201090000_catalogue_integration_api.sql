-- Public, read-only catalogue payload used by the free website integration.
-- Replaces the existing RPC without changing its signature or permissions.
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
      join public.butcher_products p on p.id = u.pid and p.butcher_id = c.butcher_id and p.active), '[]'::jsonb),
    'promotions', coalesce((select jsonb_agg(jsonb_build_object('title', o.title, 'description', o.description,
        'price', o.price, 'starts_at', o.starts_at, 'ends_at', o.ends_at) order by o.ends_at nulls last)
      from public.butcher_promotions o where o.butcher_id = c.butcher_id and o.active
        and (o.starts_at is null or o.starts_at <= now()) and (o.ends_at is null or o.ends_at > now())), '[]'::jsonb)
  )
  from public.butcher_catalogues c join public.butcher_profiles b on b.id = c.butcher_id
  where c.public_token = p_token and c.status = 'published'
$$;

revoke all on function public.get_public_catalogue(text) from public;
grant execute on function public.get_public_catalogue(text) to anon, authenticated;
notify pgrst, 'reload schema';
