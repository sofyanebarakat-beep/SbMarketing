-- Client card-design briefs and private brand assets reviewed by the platform admin.
create table if not exists public.loyalty_card_design_requests (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null unique references public.butcher_profiles(id) on delete cascade,
  style text not null default 'minimal' check (style in ('minimal','elegant','warm','colorful')),
  primary_color text not null default '#041021' check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  notes text check (notes is null or char_length(notes) <= 1200),
  asset_path text check (asset_path is null or char_length(asset_path) <= 500),
  asset_name text check (asset_name is null or char_length(asset_name) <= 255),
  status text not null default 'submitted' check (status in ('submitted','in_progress','ready','changes_requested')),
  admin_notes text check (admin_notes is null or char_length(admin_notes) <= 1200),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.loyalty_card_design_requests enable row level security;
grant select, insert, update on public.loyalty_card_design_requests to authenticated;

drop policy if exists "Merchants manage own card design request" on public.loyalty_card_design_requests;
create policy "Merchants manage own card design request" on public.loyalty_card_design_requests
for all to authenticated
using (establishment_id = (select auth.uid()) or public.is_platform_admin())
with check (establishment_id = (select auth.uid()) or public.is_platform_admin());

create or replace function public.protect_loyalty_design_admin_fields()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if not public.is_platform_admin() then
    new.establishment_id := auth.uid();
    new.status := 'submitted';
    new.admin_notes := case when tg_op='UPDATE' then old.admin_notes else null end;
  end if;
  return new;
end $$;
drop trigger if exists protect_loyalty_design_admin_fields on public.loyalty_card_design_requests;
create trigger protect_loyalty_design_admin_fields before insert or update on public.loyalty_card_design_requests
for each row execute function public.protect_loyalty_design_admin_fields();

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('loyalty-card-assets','loyalty-card-assets',false,10485760,array['image/png','image/jpeg','image/webp','image/svg+xml','application/pdf'])
on conflict (id) do update set public=false,file_size_limit=10485760,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Merchants upload own loyalty card assets" on storage.objects;
create policy "Merchants upload own loyalty card assets" on storage.objects for insert to authenticated
with check (bucket_id='loyalty-card-assets' and (storage.foldername(name))[1]=(select auth.uid())::text);

drop policy if exists "Merchants read own loyalty card assets" on storage.objects;
create policy "Merchants read own loyalty card assets" on storage.objects for select to authenticated
using (bucket_id='loyalty-card-assets' and ((storage.foldername(name))[1]=(select auth.uid())::text or public.is_platform_admin()));

drop policy if exists "Merchants replace own loyalty card assets" on storage.objects;
create policy "Merchants replace own loyalty card assets" on storage.objects for update to authenticated
using (bucket_id='loyalty-card-assets' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check (bucket_id='loyalty-card-assets' and (storage.foldername(name))[1]=(select auth.uid())::text);

create index if not exists loyalty_card_design_requests_status_idx
on public.loyalty_card_design_requests(status,submitted_at desc);

notify pgrst, 'reload schema';
