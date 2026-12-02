-- Any city can have public butcher pages (was limited to Nice / Le Mans).
create or replace function public.butcher_city_slug(value text)
returns text language sql immutable set search_path to 'public'
as $$
  select case
    when value is null or btrim(value) = '' or lower(btrim(value)) in ('à compléter','a completer') then null
    when lower(btrim(value)) = 'nice' then 'nice'
    when lower(btrim(value)) = 'le mans' then 'le-mans'
    else nullif(public.butcher_slugify(value), '')
  end
$$;

-- Lower-case before removing accents so capitals like "É" are kept ("Saint-Étienne" -> "saint-etienne").
create or replace function public.butcher_slugify(value text)
returns text language sql immutable parallel safe
as $function$
  select trim(both '-' from regexp_replace(translate(lower(coalesce(value,'')), 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿœ', 'aaaaaaceeeeiiiinooooouuuuyyo'), '[^a-z0-9]+', '-', 'g'))
$function$;

-- Postal codes: any French 5-digit code (was restricted to Nice / Le Mans).
alter table public.butcher_profiles drop constraint if exists butcher_profiles_supported_location;
alter table public.butcher_profiles add constraint butcher_profiles_supported_location check (postal_code is null or postal_code ~ '^\d{5}$');
