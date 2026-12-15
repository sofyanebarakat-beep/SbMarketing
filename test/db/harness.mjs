// Local copy of the Stamup database for tests: a real Postgres engine (PGlite) in memory, with small stand-ins for
// what Supabase provides (auth, storage, cron, net, vault), then every migration of this repo in order.
// It never connects to the real project.
import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const dir = new URL('../../supabase/migrations/', import.meta.url);

const SUPABASE = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema extensions; create schema storage; create schema cron; create schema net; create schema vault;
create extension pgcrypto with schema extensions;
set search_path = public, extensions;
grant usage on schema public, auth, extensions, storage to anon, authenticated, service_role;
-- Same defaults as Supabase: every new table and function in public is open to the API roles until it is revoked.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, raw_user_meta_data jsonb default '{}',
  raw_app_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz, email_confirmed_at timestamptz,
  encrypted_password text, phone text, updated_at timestamptz default now());
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select auth.jwt() ->> 'role' $$;
create function auth.email() returns text language sql stable as $$ select auth.jwt() ->> 'email' $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[], owner uuid, created_at timestamptz default now(), updated_at timestamptz default now());
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, owner_id text, metadata jsonb, created_at timestamptz default now());
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
create function storage.filename(name text) returns text language sql immutable as $$ select (string_to_array(name, '/'))[array_length(string_to_array(name, '/'), 1)] $$;
create function storage.extension(name text) returns text language sql immutable as $$ select reverse(split_part(reverse(name), '.', 1)) $$;
create table cron.job (jobid bigserial primary key, jobname text unique, schedule text, command text, active boolean default true);
create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.job (jobname, schedule, command) values (n, s, c) on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;
create function cron.unschedule(n text) returns boolean language plpgsql as $$ begin delete from cron.job where jobname = n; if not found then raise exception 'could not find valid entry for job %', n; end if; return true; end $$;
create function cron.unschedule(i bigint) returns boolean language plpgsql as $$ begin delete from cron.job where jobid = i; return found; end $$;
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000) returns bigint language sql as $$ select 1::bigint $$;
create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, description text default '', secret text not null, created_at timestamptz default now(), updated_at timestamptz default now());
create view vault.decrypted_secrets as select id, name, description, secret, secret as decrypted_secret, created_at, updated_at from vault.secrets;
create function vault.create_secret(new_secret text, new_name text default null, new_description text default '') returns uuid language sql as $$ insert into vault.secrets (secret, name, description) values (new_secret, new_name, new_description) returning id $$;
create function vault.update_secret(secret_id uuid, new_secret text default null, new_name text default null, new_description text default null) returns void language sql as $$ update vault.secrets set secret = coalesce(new_secret, secret), name = coalesce(new_name, name), description = coalesce(new_description, description), updated_at = now() where id = secret_id $$;
create publication supabase_realtime;
`;

// pg_cron and pg_net are C extensions that PGlite does not have: their stand-ins are above.
const clean = (sql) => sql.replace(/create extension if not exists (pg_cron|pg_net)[^;]*;/gi, 'select 1;');

// Figures imported for one real shop: they stop with an error when that shop does not exist, as in this empty database.
const DATA_IMPORTS = ['20261220230000_boucherie_gare_2026_analytics.sql', '20261220231000_boucherie_gare_2026_page_views.sql'];
export async function migrationFiles() {
  return (await readdir(dir)).filter((f) => f.endsWith('.sql') && !DATA_IMPORTS.includes(f)).sort();
}
export const migration = async (name) => clean(await readFile(new URL(name, dir), 'utf8'));

export async function openDatabase({ until } = {}) {
  const pg = await PGlite.create({ extensions: { pgcrypto } });
  await pg.exec(SUPABASE);
  for (const name of await migrationFiles()) {
    if (until && name >= until) break;
    try { await pg.exec(await migration(name)); } catch (error) { throw new Error(`${name}: ${error.message}`); }
  }
  return pg;
}

// Runs a query as the API would: role anon, authenticated (with a user id) or service_role.
export async function as(pg, who, sql, params = []) {
  const claims = who === 'anon' ? { role: 'anon' } : who === 'service_role' ? { role: 'service_role' } : { role: 'authenticated', ...who };
  return pg.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    await tx.exec(`set local role ${claims.role}`);
    return (await tx.query(sql, params)).rows;
  });
}
