-- SB Localy: business accounts, one listing per account, approved by SB Marketing (super admin).
-- Accounts are created by the localy-auth Edge Function with user metadata app = 'localy'.
-- Safe to run more than once.

-- Localy accounts are not butcher shops: the butcher profile trigger skips them.
create or replace function public.handle_new_butcher_user()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  if coalesce(new.raw_user_meta_data->>'app','') = 'localy' then return new; end if;
  insert into public.butcher_profiles (id,business_name,category,city,postal_code,address)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data->>'business_name'),''),'Boucherie'),
    case when new.raw_user_meta_data->>'category' in ('Boucherie halal','Boucherie traditionnelle','Charcuterie','Volailles') then new.raw_user_meta_data->>'category' else 'Boucherie traditionnelle' end,
    coalesce(nullif(trim(new.raw_user_meta_data->>'city'),''),'À compléter'), nullif(trim(new.raw_user_meta_data->>'postal_code'),''), nullif(trim(new.raw_user_meta_data->>'address'),''))
  on conflict (id) do nothing; return new;
end; $function$;

create table if not exists public.localy_listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  account_email text,
  status text not null default 'draft' check (status in ('draft','pending','approved','rejected','suspended')),
  business_name text not null default '' check (char_length(business_name) <= 120),
  sector text check (sector is null or sector in ('Restaurants','Beauté & bien-être','Maison & travaux','Santé','Auto & mobilité','Shopping','Services','Loisirs')),
  city text check (char_length(city) <= 80),
  area text check (char_length(area) <= 80),
  address text check (char_length(address) <= 200),
  phone text check (char_length(phone) <= 30),
  email text check (char_length(email) <= 254),
  website text check (website is null or website ~ '^https?://'),
  instagram text check (instagram is null or instagram ~ '^https://'),
  facebook text check (facebook is null or facebook ~ '^https://'),
  short_description text check (char_length(short_description) <= 160),
  description text check (char_length(description) <= 2000),
  tags text[] not null default '{}' check (cardinality(tags) <= 8),
  hours text check (char_length(hours) <= 300),
  image_url text check (image_url is null or image_url ~ '^https://'),
  gallery text[] not null default '{}' check (cardinality(gallery) <= 4),
  contact_name text check (char_length(contact_name) <= 120),
  contact_phone text check (char_length(contact_phone) <= 30),
  badge text check (char_length(badge) <= 40),
  featured boolean not null default false,
  rejection_reason text check (char_length(rejection_reason) <= 500),
  admin_note text check (char_length(admin_note) <= 2000),
  submitted_at timestamptz,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists localy_listings_status_idx on public.localy_listings(status, updated_at desc);

alter table public.localy_listings enable row level security;
revoke all on public.localy_listings from anon;
grant select, insert, update, delete on public.localy_listings to authenticated;

drop policy if exists "Localy owner or admin reads" on public.localy_listings;
create policy "Localy owner or admin reads" on public.localy_listings for select to authenticated
  using (owner_id = (select auth.uid()) or public.is_platform_admin());
drop policy if exists "Localy owner creates own" on public.localy_listings;
create policy "Localy owner creates own" on public.localy_listings for insert to authenticated
  with check (owner_id = (select auth.uid()) or public.is_platform_admin());
drop policy if exists "Localy owner or admin updates" on public.localy_listings;
create policy "Localy owner or admin updates" on public.localy_listings for update to authenticated
  using (owner_id = (select auth.uid()) or public.is_platform_admin())
  with check (owner_id = (select auth.uid()) or public.is_platform_admin());
drop policy if exists "Localy admin deletes" on public.localy_listings;
create policy "Localy admin deletes" on public.localy_listings for delete to authenticated
  using (public.is_platform_admin());

-- A business edits its content; only SB Marketing changes the status and the admin fields.
create or replace function public._localy_guard_listing()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if public.is_platform_admin() or coalesce(current_setting('localy.status_change', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'draft'; new.featured := false; new.badge := null; new.admin_note := null;
    new.rejection_reason := null; new.submitted_at := null; new.approved_at := null;
    new.account_email := lower(auth.jwt() ->> 'email');
  else
    new.owner_id := old.owner_id; new.account_email := old.account_email; new.status := old.status;
    new.featured := old.featured; new.badge := old.badge; new.admin_note := old.admin_note;
    new.rejection_reason := old.rejection_reason; new.submitted_at := old.submitted_at;
    new.approved_at := old.approved_at; new.created_at := old.created_at;
  end if;
  return new;
end $$;
drop trigger if exists localy_guard_listing on public.localy_listings;
create trigger localy_guard_listing before insert or update on public.localy_listings
for each row execute function public._localy_guard_listing();

-- Every Localy account gets its (empty) listing at once, so the admin sees each new sign-up.
create or replace function public.handle_new_localy_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.raw_user_meta_data->>'app','') <> 'localy' then return new; end if;
  perform set_config('localy.status_change', 'on', true);
  insert into public.localy_listings(owner_id, account_email, business_name, contact_name, contact_phone)
  values (new.id, lower(new.email), left(coalesce(trim(new.raw_user_meta_data->>'business_name'),''),120),
    nullif(left(trim(coalesce(new.raw_user_meta_data->>'contact_name','')),120),''),
    nullif(left(trim(coalesce(new.raw_user_meta_data->>'phone','')),30),''))
  on conflict (owner_id) do nothing;
  perform set_config('localy.status_change', '', true);
  return new;
end $$;
drop trigger if exists on_localy_auth_user_created on auth.users;
create trigger on_localy_auth_user_created after insert on auth.users
for each row execute function public.handle_new_localy_user();

-- The business sends its listing for review once the essentials are filled in.
create or replace function public.localy_submit_listing()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.localy_listings; v_missing text[] := '{}';
begin
  select * into v from public.localy_listings where owner_id = auth.uid();
  if v.id is null then raise exception 'listing_not_found'; end if;
  if v.status not in ('draft','rejected') then raise exception 'listing_not_editable'; end if;
  if char_length(trim(v.business_name)) < 2 then v_missing := array_append(v_missing, 'business_name'); end if;
  if v.sector is null then v_missing := array_append(v_missing, 'sector'); end if;
  if char_length(trim(coalesce(v.city,''))) < 2 then v_missing := array_append(v_missing, 'city'); end if;
  if char_length(trim(coalesce(v.address,''))) < 5 then v_missing := array_append(v_missing, 'address'); end if;
  if char_length(trim(coalesce(v.phone,''))) < 6 then v_missing := array_append(v_missing, 'phone'); end if;
  if char_length(trim(coalesce(v.description,''))) < 60 then v_missing := array_append(v_missing, 'description'); end if;
  if v.image_url is null then v_missing := array_append(v_missing, 'image_url'); end if;
  if cardinality(v_missing) > 0 then return jsonb_build_object('error','incomplete','missing',to_jsonb(v_missing)); end if;
  perform set_config('localy.status_change', 'on', true);
  update public.localy_listings set status = 'pending', submitted_at = now(), rejection_reason = null where id = v.id;
  return jsonb_build_object('status','pending');
end $$;
revoke all on function public.localy_submit_listing() from public, anon;
grant execute on function public.localy_submit_listing() to authenticated;

-- Super admin: all accounts with their sign-up state.
create or replace function public.localy_admin_listings()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(l) || jsonb_build_object(
      'email_confirmed_at', u.email_confirmed_at, 'last_sign_in_at', u.last_sign_in_at, 'account_created_at', u.created_at)
    order by l.updated_at desc)
    from public.localy_listings l join auth.users u on u.id = l.owner_id), '[]'::jsonb);
end $$;
revoke all on function public.localy_admin_listings() from public, anon;
grant execute on function public.localy_admin_listings() to authenticated;

create or replace function public.localy_admin_set_status(p_id uuid, p_status text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.localy_listings;
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status not in ('draft','pending','approved','rejected','suspended') then raise exception 'invalid_status'; end if;
  update public.localy_listings set status = p_status,
    approved_at = case when p_status = 'approved' then coalesce(approved_at, now()) else approved_at end,
    rejection_reason = case when p_status in ('rejected','suspended') then nullif(left(trim(coalesce(p_reason,'')),500),'') else null end
  where id = p_id returning * into v;
  if v.id is null then raise exception 'listing_not_found'; end if;
  return to_jsonb(v);
end $$;
revoke all on function public.localy_admin_set_status(uuid, text, text) from public, anon;
grant execute on function public.localy_admin_set_status(uuid, text, text) to authenticated;

-- Public directory: approved listings only, public fields only.
create or replace function public.localy_public_listings()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',business_name,'sector',sector,'city',city,'area',area,
    'address',address,'phone',phone,'email',email,'website',website,'instagram',instagram,'facebook',facebook,
    'short_description',short_description,'description',description,'tags',tags,'hours',hours,
    'image',image_url,'gallery',gallery,'badge',badge,'featured',featured,'approved_at',approved_at)
    order by featured desc, approved_at desc), '[]'::jsonb)
  from public.localy_listings where status = 'approved'
$$;
revoke all on function public.localy_public_listings() from public;
grant execute on function public.localy_public_listings() to anon, authenticated;

-- E-mails sent by localy-auth, to limit them per address (not readable from the browser).
create table if not exists public.localy_auth_emails (
  id bigint generated always as identity primary key,
  email text not null,
  kind text not null,
  created_at timestamptz not null default now()
);
create index if not exists localy_auth_emails_idx on public.localy_auth_emails(email, created_at desc);
alter table public.localy_auth_emails enable row level security;
revoke all on public.localy_auth_emails from anon, authenticated;

-- Photos: public read; each account writes only in its own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('localy-media', 'localy-media', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "Localy media owner writes" on storage.objects;
create policy "Localy media owner writes" on storage.objects for insert to authenticated
  with check (bucket_id = 'localy-media' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_platform_admin()));
drop policy if exists "Localy media owner updates" on storage.objects;
create policy "Localy media owner updates" on storage.objects for update to authenticated
  using (bucket_id = 'localy-media' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_platform_admin()));
drop policy if exists "Localy media owner deletes" on storage.objects;
create policy "Localy media owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'localy-media' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_platform_admin()));

notify pgrst, 'reload schema';
