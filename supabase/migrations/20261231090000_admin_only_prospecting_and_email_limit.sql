-- 1. Prospecting (cm_*): the policies said "any signed-in account", so a shop could read, change or delete these rows.
--    Now administrators only, like the other agency tables. No row is changed.
--    These tables come from supabase/cold_marketing.sql, not from a migration: skipped where they do not exist.
do $$
declare t text;
begin
  foreach t in array array['cm_contacts', 'cm_events', 'cm_templates'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for all to authenticated using ((select public.is_platform_admin())) with check ((select public.is_platform_admin()))', t || '_admin', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke truncate, references, trigger on public.%I from authenticated', t);
  end loop;
end $$;

-- 2. Sending limit of the admin e-mails (send-client-report, send-devis): a stolen session cannot send without end.
create table if not exists public.admin_email_log (
  id bigint generated always as identity primary key,
  admin_id uuid not null, function_name text not null, sent_at timestamptz not null default now()
);
create index if not exists admin_email_log_recent on public.admin_email_log (admin_id, sent_at desc);
alter table public.admin_email_log enable row level security; -- no policy: only the server reads it
revoke all on public.admin_email_log from anon, authenticated;

-- Counts one e-mail, or refuses it: 120 per minute and 1000 per 24 hours, for one administrator.
create or replace function public.admin_email_quota(p_admin uuid, p_function text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_minute int; v_day int; v_first timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('admin_email_quota'), hashtext(p_admin::text)); -- two e-mails at once are counted one after the other
  delete from admin_email_log where sent_at < now() - interval '2 days';
  select count(*) filter (where sent_at > now() - interval '1 minute'), count(*), min(sent_at) into v_minute, v_day, v_first
    from admin_email_log where admin_id = p_admin and sent_at > now() - interval '24 hours';
  if v_day >= 1000 then return jsonb_build_object('allowed', false, 'retry_after', ceil(extract(epoch from v_first + interval '24 hours' - now()))::int); end if;
  if v_minute >= 120 then return jsonb_build_object('allowed', false, 'retry_after', 60); end if;
  insert into admin_email_log (admin_id, function_name) values (p_admin, left(p_function, 60));
  return jsonb_build_object('allowed', true);
end $$;
revoke all on function public.admin_email_quota(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_email_quota(uuid, text) to service_role;
