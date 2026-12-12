-- Reusable client feature access, reporting (SEO/GEO, Social Media) and content approval workspace.
-- Enforces per-client module permissions in PostgreSQL RLS and RPCs (not only in UI).
-- Safe to run more than once; preserves all existing data.

create table if not exists public.client_feature_access (
  client_id uuid primary key references public.butcher_profiles(id) on delete cascade,
  loyalty boolean not null default true,
  analytics boolean not null default false,
  seo_geo boolean not null default false,
  social_media boolean not null default false,
  content_calendar boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

-- Server-side feature gate used by RLS policies and RPCs.
create or replace function public.client_has_feature(p_client_id uuid, p_feature text)
returns boolean language sql stable security definer set search_path = public as $$
  select case p_feature
    when 'loyalty' then coalesce((select loyalty from public.client_feature_access where client_id = p_client_id), true)
    when 'analytics' then coalesce((select analytics from public.client_feature_access where client_id = p_client_id), false)
    when 'seo_geo' then coalesce((select seo_geo from public.client_feature_access where client_id = p_client_id), false)
    when 'social_media' then coalesce((select social_media from public.client_feature_access where client_id = p_client_id), false)
    when 'content_calendar' then coalesce((select content_calendar from public.client_feature_access where client_id = p_client_id), false)
    else false
  end
$$;
revoke all on function public.client_has_feature(uuid, text) from public;
grant execute on function public.client_has_feature(uuid, text) to authenticated;

create table if not exists public.content_calendar_items (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.butcher_profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  caption text not null default '' check (char_length(caption) <= 5000),
  platform text not null check (platform in ('instagram','facebook','linkedin','tiktok','google_business','other')),
  content_type text not null check (content_type in ('post','story','reel','video','article','other')),
  scheduled_at timestamptz,
  approval_deadline timestamptz,
  client_notes text check (char_length(client_notes) <= 3000),
  status text not null default 'draft' check (status in ('draft','ready_for_review','changes_requested','approved','rejected','scheduled','published')),
  version_number integer not null default 1 check (version_number > 0),
  submitted_at timestamptz,
  decided_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists content_calendar_client_date_idx on public.content_calendar_items(client_id, scheduled_at);
create index if not exists content_calendar_review_idx on public.content_calendar_items(status, approval_deadline) where status = 'ready_for_review';

create table if not exists public.content_calendar_media (
  id uuid primary key default gen_random_uuid(),
  content_id uuid not null references public.content_calendar_items(id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  mime_type text not null check (mime_type like 'image/%' or mime_type like 'video/%'),
  file_size bigint not null check (file_size between 1 and 52428800),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.content_calendar_feedback (
  id uuid primary key default gen_random_uuid(),
  content_id uuid not null references public.content_calendar_items(id) on delete cascade,
  client_id uuid not null references public.butcher_profiles(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  decision text not null check (decision in ('approved','changes_requested','rejected','comment')),
  comment text check (char_length(comment) <= 3000),
  version_number integer not null,
  created_at timestamptz not null default now()
);

create table if not exists public.content_calendar_versions (
  id uuid primary key default gen_random_uuid(),
  content_id uuid not null references public.content_calendar_items(id) on delete cascade,
  version_number integer not null,
  snapshot jsonb not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(content_id, version_number)
);

create table if not exists public.content_calendar_audit_log (
  id bigint generated always as identity primary key,
  content_id uuid references public.content_calendar_items(id) on delete cascade,
  client_id uuid not null references public.butcher_profiles(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Separate table for internal Super Admin notes: clients have zero grants/policies on it.
create table if not exists public.content_calendar_admin_notes (
  content_id uuid primary key references public.content_calendar_items(id) on delete cascade,
  notes text check (char_length(notes) <= 5000),
  updated_at timestamptz not null default now()
);

create table if not exists public.client_notifications (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.butcher_profiles(id) on delete cascade,
  content_id uuid references public.content_calendar_items(id) on delete cascade,
  title text not null,
  body text not null,
  route text,
  read_at timestamptz,
  email_sent_at timestamptz,
  reminder_key text unique,
  created_at timestamptz not null default now()
);

create table if not exists public.seo_geo_metrics (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.butcher_profiles(id) on delete cascade,
  report_month date not null,
  visibility_summary text,
  local_seo_status text,
  google_business_status text,
  impressions integer not null default 0,
  clicks integer not null default 0,
  keywords jsonb not null default '[]'::jsonb,
  tasks jsonb not null default '[]'::jsonb,
  recommendations text,
  monthly_report text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique(client_id, report_month)
);

create table if not exists public.social_media_metrics (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.butcher_profiles(id) on delete cascade,
  report_month date not null,
  connected_channels text[] not null default '{}',
  followers integer not null default 0,
  reach integer not null default 0,
  impressions integer not null default 0,
  engagement numeric(8,2) not null default 0,
  posts_published integer not null default 0,
  summary text,
  recent_content jsonb not null default '[]'::jsonb,
  api_metadata jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique(client_id, report_month)
);

alter table public.client_feature_access enable row level security;
alter table public.content_calendar_items enable row level security;
alter table public.content_calendar_media enable row level security;
alter table public.content_calendar_feedback enable row level security;
alter table public.content_calendar_versions enable row level security;
alter table public.content_calendar_audit_log enable row level security;
alter table public.content_calendar_admin_notes enable row level security;
alter table public.client_notifications enable row level security;
alter table public.seo_geo_metrics enable row level security;
alter table public.social_media_metrics enable row level security;

grant select on public.client_feature_access, public.content_calendar_items, public.content_calendar_media,
  public.content_calendar_feedback, public.content_calendar_versions, public.content_calendar_audit_log,
  public.client_notifications, public.seo_geo_metrics, public.social_media_metrics to authenticated;
grant insert, update, delete on public.client_feature_access, public.content_calendar_items, public.content_calendar_media,
  public.content_calendar_versions, public.content_calendar_audit_log, public.content_calendar_admin_notes,
  public.client_notifications, public.seo_geo_metrics, public.social_media_metrics to authenticated;
grant select on public.content_calendar_admin_notes to authenticated;

-- Idempotent RLS policies enforcing both client ownership AND enabled feature permissions.
drop policy if exists "Clients read own features" on public.client_feature_access;
create policy "Clients read own features" on public.client_feature_access
  for select to authenticated using (client_id = auth.uid() or public.is_platform_admin());
drop policy if exists "Admins manage client features" on public.client_feature_access;
create policy "Admins manage client features" on public.client_feature_access
  for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());

drop policy if exists "Clients read assigned content" on public.content_calendar_items;
create policy "Clients read assigned content" on public.content_calendar_items
  for select to authenticated using (
    (client_id = auth.uid() and status <> 'draft' and public.client_has_feature(auth.uid(), 'content_calendar'))
    or public.is_platform_admin()
  );
drop policy if exists "Admins manage content" on public.content_calendar_items;
create policy "Admins manage content" on public.content_calendar_items
  for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());

drop policy if exists "Clients read content media" on public.content_calendar_media;
create policy "Clients read content media" on public.content_calendar_media
  for select to authenticated using (
    exists (
      select 1 from public.content_calendar_items i
      where i.id = content_id
        and ((i.client_id = auth.uid() and i.status <> 'draft' and public.client_has_feature(auth.uid(), 'content_calendar'))
             or public.is_platform_admin())
    )
  );
drop policy if exists "Admins manage content media" on public.content_calendar_media;
create policy "Admins manage content media" on public.content_calendar_media
  for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());

drop policy if exists "Clients read content feedback" on public.content_calendar_feedback;
create policy "Clients read content feedback" on public.content_calendar_feedback
  for select to authenticated using (
    (client_id = auth.uid() and public.client_has_feature(auth.uid(), 'content_calendar'))
    or public.is_platform_admin()
  );

drop policy if exists "Clients read content versions" on public.content_calendar_versions;
create policy "Clients read content versions" on public.content_calendar_versions
  for select to authenticated using (
    exists (
      select 1 from public.content_calendar_items i
      where i.id = content_id
        and ((i.client_id = auth.uid() and i.status <> 'draft' and public.client_has_feature(auth.uid(), 'content_calendar'))
             or public.is_platform_admin())
    )
  );
drop policy if exists "Admins manage content versions" on public.content_calendar_versions;
create policy "Admins manage content versions" on public.content_calendar_versions
  for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());

drop policy if exists "Clients read content audit" on public.content_calendar_audit_log;
create policy "Clients read content audit" on public.content_calendar_audit_log
  for select to authenticated using (
    (client_id = auth.uid() and public.client_has_feature(auth.uid(), 'content_calendar'))
    or public.is_platform_admin()
  );
drop policy if exists "Admins write content audit" on public.content_calendar_audit_log;
create policy "Admins write content audit" on public.content_calendar_audit_log
  for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());

drop policy if exists "Admins manage private notes" on public.content_calendar_admin_notes;
create policy "Admins manage private notes" on public.content_calendar_admin_notes
  for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());

drop policy if exists "Clients read own notifications" on public.client_notifications;
create policy "Clients read own notifications" on public.client_notifications
  for select to authenticated using (client_id = auth.uid() or public.is_platform_admin());
drop policy if exists "Clients mark notifications read" on public.client_notifications;
create policy "Clients mark notifications read" on public.client_notifications
  for update to authenticated using (client_id = auth.uid()) with check (client_id = auth.uid());
drop policy if exists "Admins manage client notifications" on public.client_notifications;
create policy "Admins manage client notifications" on public.client_notifications
  for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());

drop policy if exists "Clients read own SEO" on public.seo_geo_metrics;
create policy "Clients read own SEO" on public.seo_geo_metrics
  for select to authenticated using (
    (client_id = auth.uid() and public.client_has_feature(auth.uid(), 'seo_geo'))
    or public.is_platform_admin()
  );
drop policy if exists "Admins manage SEO" on public.seo_geo_metrics;
create policy "Admins manage SEO" on public.seo_geo_metrics
  for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());

drop policy if exists "Clients read own social metrics" on public.social_media_metrics;
create policy "Clients read own social metrics" on public.social_media_metrics
  for select to authenticated using (
    (client_id = auth.uid() and public.client_has_feature(auth.uid(), 'social_media'))
    or public.is_platform_admin()
  );
drop policy if exists "Admins manage social metrics" on public.social_media_metrics;
create policy "Admins manage social metrics" on public.social_media_metrics
  for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());

-- Client approval / changes-requested / rejection RPC (enforces ownership + feature flag + required comment).
create or replace function public.respond_to_content_calendar(p_content_id uuid, p_decision text, p_comment text default null)
returns public.content_calendar_items language plpgsql security definer set search_path = public as $$
declare v_item public.content_calendar_items; v_comment text := nullif(btrim(coalesce(p_comment, '')), '');
begin
  if auth.uid() is null or not public.client_has_feature(auth.uid(), 'content_calendar') then
    raise exception 'feature_not_enabled' using errcode = '42501';
  end if;
  if p_decision not in ('approved','changes_requested','rejected') then
    raise exception 'invalid_decision';
  end if;
  if p_decision in ('changes_requested','rejected') and v_comment is null then
    raise exception 'comment_required';
  end if;
  select * into v_item from public.content_calendar_items
   where id = p_content_id and client_id = auth.uid() and status = 'ready_for_review'
   for update;
  if v_item.id is null then
    raise exception 'content_not_available' using errcode = '42501';
  end if;
  update public.content_calendar_items
     set status = p_decision,
         client_notes = coalesce(v_comment, client_notes),
         decided_at = now(),
         updated_at = now()
   where id = v_item.id returning * into v_item;
  insert into public.content_calendar_feedback(content_id, client_id, author_id, decision, comment, version_number)
  values (v_item.id, v_item.client_id, auth.uid(), p_decision, v_comment, v_item.version_number);
  insert into public.content_calendar_audit_log(content_id, client_id, actor_id, action, metadata)
  values (v_item.id, v_item.client_id, auth.uid(), p_decision,
          jsonb_build_object('comment', v_comment, 'version', v_item.version_number));
  return v_item;
end $$;
revoke all on function public.respond_to_content_calendar(uuid, text, text) from public, anon;
grant execute on function public.respond_to_content_calendar(uuid, text, text) to authenticated;

-- Private storage bucket for content calendar images & videos (50 MB max).
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('loyalty-content-media', 'loyalty-content-media', false, 52428800,
        array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Content media read" on storage.objects;
create policy "Content media read" on storage.objects
  for select to authenticated using (
    bucket_id = 'loyalty-content-media'
    and (
      (((storage.foldername(name))[1])::uuid = auth.uid() and public.client_has_feature(auth.uid(), 'content_calendar'))
      or public.is_platform_admin()
    )
  );
drop policy if exists "Content media admin upload" on storage.objects;
create policy "Content media admin upload" on storage.objects
  for insert to authenticated with check (bucket_id = 'loyalty-content-media' and public.is_platform_admin());
drop policy if exists "Content media admin delete" on storage.objects;
create policy "Content media admin delete" on storage.objects
  for delete to authenticated using (bucket_id = 'loyalty-content-media' and public.is_platform_admin());

notify pgrst, 'reload schema';
