-- Butcher logo, editable by the butcher (own row) and the platform admin.
-- Shown as the avatar in content-calendar social previews and the dashboard sidebar.
alter table public.butcher_profiles add column if not exists logo_url text;
