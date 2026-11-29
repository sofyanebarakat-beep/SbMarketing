-- Authentication and per-butcher profile storage for butcher.sbmarketing.fr.
-- Safe to run more than once in the Supabase SQL editor.

create table if not exists public.butcher_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  business_name text not null check (char_length(business_name) between 2 and 120),
  category text not null check (category in ('Boucherie halal','Boucherie traditionnelle','Charcuterie','Volailles')),
  city text not null check (char_length(city) between 2 and 100)
);

alter table public.butcher_profiles enable row level security;
grant select, insert, update on table public.butcher_profiles to authenticated;

drop policy if exists "Butchers can read their own profile" on public.butcher_profiles;
create policy "Butchers can read their own profile"
on public.butcher_profiles for select to authenticated
using ((select auth.uid()) = id);

drop policy if exists "Butchers can insert their own profile" on public.butcher_profiles;
create policy "Butchers can insert their own profile"
on public.butcher_profiles for insert to authenticated
with check ((select auth.uid()) = id);

drop policy if exists "Butchers can update their own profile" on public.butcher_profiles;
create policy "Butchers can update their own profile"
on public.butcher_profiles for update to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

create or replace function public.handle_new_butcher_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.butcher_profiles (id, business_name, category, city)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'business_name'), ''), 'Boucherie'),
    case when new.raw_user_meta_data ->> 'category' in ('Boucherie halal','Boucherie traditionnelle','Charcuterie','Volailles') then new.raw_user_meta_data ->> 'category' else 'Boucherie traditionnelle' end,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'city'), ''), 'À compléter')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_butcher_auth_user_created on auth.users;
create trigger on_butcher_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_butcher_user();

-- Backfill profiles for existing users carrying butcher metadata.
insert into public.butcher_profiles (id, business_name, category, city)
select id,
  coalesce(nullif(trim(raw_user_meta_data ->> 'business_name'), ''), 'Boucherie'),
  case when raw_user_meta_data ->> 'category' in ('Boucherie halal','Boucherie traditionnelle','Charcuterie','Volailles') then raw_user_meta_data ->> 'category' else 'Boucherie traditionnelle' end,
  coalesce(nullif(trim(raw_user_meta_data ->> 'city'), ''), 'À compléter')
from auth.users
where raw_user_meta_data ? 'business_name'
on conflict (id) do nothing;

notify pgrst, 'reload schema';
