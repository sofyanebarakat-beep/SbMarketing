-- Activation requests from legacy clients created manually by the Super Admin.

create table if not exists public.client_feature_activation_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.butcher_profiles(id) on delete cascade,
  feature text not null check (feature in (
    'analytics', 'seo_geo', 'social_media', 'content_calendar', 'credits',
    'google_reviews', 'ads', 'team', 'support_chat'
  )),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (client_id, feature)
);

alter table public.client_feature_activation_requests enable row level security;
grant select on public.client_feature_activation_requests to authenticated;

drop policy if exists "Clients read own feature activation requests" on public.client_feature_activation_requests;
create policy "Clients read own feature activation requests"
  on public.client_feature_activation_requests
  for select to authenticated
  using (client_id = auth.uid() or public.is_platform_admin());

drop policy if exists "Admins manage feature activation requests" on public.client_feature_activation_requests;
create policy "Admins manage feature activation requests"
  on public.client_feature_activation_requests
  for all to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

notify pgrst, 'reload schema';
