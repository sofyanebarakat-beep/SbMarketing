-- The platform administrator can open the regular merchant dashboard, but the
-- original profile backfill only covered users carrying butcher metadata.
-- Give the administrator a merchant profile so loyalty RPCs can use the same
-- establishment foreign keys and authorization rules as every other butcher.
insert into public.butcher_profiles (
  id,
  business_name,
  category,
  city
)
select
  id,
  'Les Artisans Bouchers',
  'Boucherie traditionnelle',
  'Paris'
from auth.users
where lower(email) = 'sofyanebarakat@gmail.com'
on conflict (id) do nothing;

notify pgrst, 'reload schema';
