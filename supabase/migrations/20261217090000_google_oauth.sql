-- Stamup · Google Business Profile, step 3: what the Google sign-in needs on the server. Stamup's own sign-in is not touched.
-- Safe to run more than once. Undo: supabase/rollback/20261217090000_google_oauth.down.sql (before the one of step 2).

-- One attempt at a time per shop, 10 minutes, used once. Only the SHA-256 of "state" is kept. The PKCE verifier stays here:
-- a code seen in a browser is worth nothing without it.
create table if not exists public.client_google_oauth_states (
  client_id uuid primary key references public.butcher_profiles(id) on delete cascade,
  state_hash text not null unique check (state_hash ~ '^[0-9a-f]{64}$'),
  code_verifier text not null check (code_verifier ~ '^[A-Za-z0-9_-]{43,128}$'),
  expires_at timestamptz not null default now() + interval '10 minutes'
);
create index if not exists client_google_oauth_states_expiry on public.client_google_oauth_states (expires_at);
alter table public.client_google_oauth_states enable row level security; -- no policy: nobody reads it through the API
revoke all on public.client_google_oauth_states from public, anon, authenticated, service_role;

alter table public.client_google_connections add column if not exists last_checked_at timestamptz; -- last answer from Google about the token

-- The owner of a shop with the paid module. Team members and visitors are refused.
create or replace function public.google_server_authorize(p_client_id uuid)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if p_client_id is null or not exists (select 1 from public.butcher_profiles where id = p_client_id)
     or exists (select 1 from public.client_staff_members where staff_user_id = p_client_id) then raise exception 'owner_required'; end if;
  if not public.client_has_feature(p_client_id, 'google_reviews') then raise exception 'feature_not_enabled'; end if;
end $$;

create or replace function public.google_server_oauth_begin(p_client_id uuid, p_state_hash text, p_code_verifier text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.google_server_authorize(p_client_id);
  delete from public.client_google_oauth_states where expires_at < now();
  insert into public.client_google_oauth_states (client_id, state_hash, code_verifier) values (p_client_id, p_state_hash, p_code_verifier)
  on conflict (client_id) do update set state_hash = excluded.state_hash, code_verifier = excluded.code_verifier, expires_at = excluded.expires_at;
end $$;

-- Gives the PKCE verifier once, to the shop that started. Empty: unknown, expired, already used or started by another shop.
create or replace function public.google_server_oauth_consume(p_client_id uuid, p_state_hash text)
returns text language plpgsql security definer set search_path = public as $$
declare v_state public.client_google_oauth_states;
begin
  perform public.google_server_authorize(p_client_id);
  delete from public.client_google_oauth_states where client_id = p_client_id and state_hash = p_state_hash returning * into v_state;
  return case when v_state.expires_at > now() then v_state.code_verifier end;
end $$;

-- State of a connection, without its token. connected_at also identifies the authorization the token belongs to.
create or replace function public.google_server_connection(p_client_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('account_id', google_account_id, 'account_email', google_account_email, 'status', status,
    'connected_at', connected_at, 'last_error_code', last_error_code, 'last_checked_at', last_checked_at)
  from public.client_google_connections where client_id = p_client_id
$$;

-- Revoking at Google ends the access of the whole Google account, for every shop that uses it.
create or replace function public.google_server_account_shared(p_account_id text, p_client_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.client_google_connections where google_account_id = p_account_id and client_id <> p_client_id and status <> 'revoke_pending')
$$;

-- Result of asking Google for an access token. Ignored when the shop has connected again in the meantime.
create or replace function public.google_server_token_checked(p_client_id uuid, p_connected_at timestamptz, p_error_code text default null)
returns void language sql security definer set search_path = public as $$
  update public.client_google_connections set last_checked_at = now(), last_error_code = p_error_code, updated_at = now(),
    status = case when p_error_code in ('invalid_grant','scope_missing') then 'reconnect_required' else status end
  where client_id = p_client_id and connected_at = p_connected_at and status = 'connected'
$$;

-- Work of the hourly check: connections without news for a day, and those to revoke because the module has been off for 7 days.
create or replace function public.google_server_connections_to_check(p_limit integer default 50)
returns table (client_id uuid, status text) language sql stable security definer set search_path = public as $$
  select c.client_id, c.status from public.client_google_connections c
  where c.status = 'revoke_pending' or (c.status = 'connected' and public.client_has_feature(c.client_id, 'google_reviews')
    and coalesce(c.last_checked_at, c.connected_at) < now() - interval '1 day')
  order by coalesce(c.last_checked_at, c.connected_at) limit least(greatest(p_limit, 1), 100)
$$;

create or replace function public.google_server_log(p_client_id uuid, p_actor uuid, p_event text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_event not in ('google_connected','google_disconnected') then raise exception 'invalid_event'; end if;
  insert into public.loyalty_audit_logs (establishment_id, actor_id, event_type) values (p_client_id, p_actor, p_event);
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('google_server_authorize',
    'google_server_oauth_begin','google_server_oauth_consume','google_server_connection','google_server_account_shared','google_server_token_checked',
    'google_server_connections_to_check','google_server_log') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- Hourly check. It does nothing until both Vault secrets exist, so a test project never calls production:
--   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1', 'google_functions_url');
--   select vault.create_secret('<same value as the function secret GOOGLE_CRON_SECRET>', 'google_cron_secret');
select cron.unschedule('google-token-check') where exists (select 1 from cron.job where jobname = 'google-token-check');
select cron.schedule('google-token-check', '15 * * * *', $cron$
  select net.http_post(
    url := u.decrypted_secret || '/google-token-refresh',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', s.decrypted_secret),
    body := '{}'::jsonb, timeout_milliseconds := 60000)
  from vault.decrypted_secrets u, vault.decrypted_secrets s
  where u.name = 'google_functions_url' and s.name = 'google_cron_secret'
$cron$);

notify pgrst, 'reload schema';
