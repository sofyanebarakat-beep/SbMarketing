// Security and behaviour of the Google Business Profile tables. Run: npm run test:db
// All names, reviews and figures below exist only in the in-memory test database.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { as, migration, openDatabase } from './harness.mjs';

const FILE = '20261216090000_google_business_profile.sql';
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const A = { sub: id(1), email: 'a@test.local' }, B = { sub: id(2), email: 'b@test.local' }, OFF = { sub: id(3), email: 'off@test.local' };
const STAFF = { sub: id(4), email: 'staff@test.local' }, ADMIN = { sub: id(5), email: 'admin@test.local', app_metadata: { role: 'platform_admin' } };
const MANAGER = { sub: id(6), email: 'manager@test.local' };
const TABLES = ['client_google_connections', 'client_google_locations', 'client_google_reviews', 'client_google_metrics_daily', 'client_google_reputation_snapshots', 'client_google_sync_logs'];
const ago = (days) => new Date(Date.now() - days * 864e5).toISOString();
let pg, loc = {};

const server = (sql, params) => as(pg, 'service_role', sql, params);
const one = async (who, sql, params) => Object.values((await as(pg, who, sql, params))[0])[0];
const count = (who, table, where = 'true') => one(who, `select count(*)::int from public.${table} where ${where}`);
const review = (n, extra = {}) => ({ google_review_id: `r${n}`, reviewer_name: `Auteur ${n}`, star_rating: 5, comment: `Texte ${n}`, review_created_at: ago(n), ...extra });
const saveReviews = (location, rows, at) => one('service_role', 'select public.google_server_save_reviews($1, $2::jsonb, $3)', [location, JSON.stringify(rows), at ?? new Date().toISOString()]);
const connect = (who, account, token) => one('service_role', 'select public.google_server_save_connection($1, $2, $3, $4, $5)', [who.sub, account, `${account}@gmail.test`, ['business.manage'], token]);
const saveLocations = (who, numbers) => one('service_role', 'select public.google_server_save_locations($1, $2::jsonb, true)', [who.sub, JSON.stringify(numbers.map((n) => ({ google_account_name: 'accounts/1', google_location_name: `locations/${n}`, title: `Commerce ${n}`, is_verified: true })))]);
const feature = (who, on) => as(pg, ADMIN, 'insert into public.client_feature_access (client_id, google_reviews) values ($1, $2) on conflict (client_id) do update set google_reviews = excluded.google_reviews', [who.sub, on]);

before(async () => {
  pg = await openDatabase();
  for (const u of [A, B, OFF, STAFF, ADMIN, MANAGER]) await pg.query('insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values ($1, $2, $3, $4)', [u.sub, u.email, { business_name: u.email, city: 'Nice' }, u.app_metadata ?? {}]);
  await feature(A, true); await feature(B, true);
  for (const [u, role] of [[STAFF, 'cashier'], [MANAGER, 'manager']]) await pg.query("insert into public.client_staff_members (owner_client_id, staff_user_id, email, full_name, role) values ($1, $2, $3, 'Équipe', $4)", [A.sub, u.sub, u.email, role]);
  await connect(A, 'acc-a', 'token-a'); await connect(B, 'acc-b', 'token-b');
  await saveLocations(A, [11, 12]); await saveLocations(B, [21]);
  for (const r of (await pg.query('select id, google_location_name n from public.client_google_locations')).rows) loc[r.n.slice(10)] = r.id;
  await as(pg, A, 'select public.save_my_google_locations($1, $2)', [[loc[11], loc[12]], loc[11]]);
  await saveReviews(loc[11], [review(1, { reply_comment: 'Merci' }), review(2, { star_rating: 2 }), review(3)]);
  await saveReviews(loc[12], [review(1)]);
  await saveReviews(loc[21], [review(1), review(2)]);
  for (const l of [loc[11], loc[21]]) {
    await server('select public.google_server_save_metrics($1, $2::jsonb)', [l, JSON.stringify([{ metric_date: ago(2).slice(0, 10), metric: 'CALL_CLICKS', value: 4 }])]);
    await server('select public.google_server_save_reputation($1, 4.6, 120)', [l]);
    const log = (await server("insert into public.client_google_sync_logs (client_id, location_id, job) select client_id, id, 'reviews' from public.client_google_locations where id = $1 returning id", [l]))[0].id;
    await server('select public.google_server_finish_sync($1, 3, 1)', [log]);
  }
});

test('a shop reads its own data and never another shop’s', async () => {
  for (const t of TABLES) {
    assert.ok(await count(A, t) > 0, `${t}: own rows`);
    assert.equal(await count(A, t, `client_id <> '${A.sub}'`), 0, t);
    assert.equal(await count(A, t, `client_id = '${B.sub}'`), 0, t);
  }
  assert.equal((await as(pg, A, 'select * from public.google_reviews_page($1)', [B.sub])).length, 0);
  assert.equal((await as(pg, A, 'select * from public.google_reviews_page($1, $2)', [A.sub, loc[21]])).length, 0);
  assert.equal((await one(A, 'select public.google_reputation_summary($1)', [B.sub])).source, 'none');
  await assert.rejects(as(pg, A, 'select public.google_reputation_summary($1, $2)', [B.sub, loc[21]]), /location_not_found/);
  await assert.rejects(as(pg, A, 'select public.save_my_google_locations($1, $2)', [[loc[21]], loc[21]]), /location_not_found/);
});

test('visitors read nothing', async () => {
  for (const t of TABLES) await assert.rejects(count('anon', t), /permission denied/, t);
  await assert.rejects(as(pg, 'anon', 'select public.client_request_google_module()'), /permission denied/);
});

test('no browser account can write, not even the Super Admin', async () => {
  for (const who of [A, ADMIN]) for (const t of TABLES) {
    await assert.rejects(as(pg, who, `delete from public.${t}`), /permission denied/, t);
    await assert.rejects(as(pg, who, `update public.${t} set client_id = client_id`), /permission denied/, t);
    await assert.rejects(as(pg, who, `insert into public.${t} (client_id) values ('${A.sub}')`), /permission denied/, t);
  }
});

test('server functions and tokens are out of reach of browsers', async () => {
  const fns = (await pg.query("select oid::regprocedure::text f, proname from pg_proc where pronamespace = 'public'::regnamespace and (proname like 'google\\_server\\_%' or proname in ('_google_purge_expired','_google_active_location','_google_require_client'))")).rows;
  assert.ok(fns.length >= 11);
  for (const { f } of fns) for (const role of ['anon', 'authenticated']) assert.equal((await pg.query('select has_function_privilege($1, $2, $3) x', [role, f, 'execute'])).rows[0].x, false, `${role} ${f}`);
  for (const who of [A, ADMIN]) {
    await assert.rejects(as(pg, who, 'select token_secret_id from public.client_google_connections'), /permission denied/);
    await assert.rejects(as(pg, who, 'select * from public.client_google_connections'), /permission denied/);
    await assert.rejects(as(pg, who, 'select * from vault.decrypted_secrets'), /permission denied/);
  }
  assert.equal(await one('service_role', 'select public.google_server_refresh_token($1)', [A.sub]), 'token-a');
  const columns = (await pg.query("select column_name c from information_schema.columns where table_schema = 'public' and table_name like 'client_google%' and column_name ~ 'token|secret'")).rows;
  assert.deepEqual(columns, [{ c: 'token_secret_id' }]);
});

test('Super Admin: state always, reviews and statistics only with the shop’s agreement', async () => {
  for (const t of ['client_google_connections', 'client_google_locations', 'client_google_sync_logs']) assert.ok(await count(ADMIN, t, `client_id = '${A.sub}'`) > 0, t);
  const data = ['client_google_reviews', 'client_google_metrics_daily', 'client_google_reputation_snapshots'];
  for (const t of data) assert.equal(await count(ADMIN, t), 0, t);
  await as(pg, A, 'select public.save_my_google_sharing(true)');
  for (const t of data) { assert.ok(await count(ADMIN, t, `client_id = '${A.sub}'`) > 0, t); assert.equal(await count(ADMIN, t, `client_id = '${B.sub}'`), 0, t); }
  assert.equal((await one(ADMIN, 'select public.google_reputation_summary($1)', [A.sub])).total_reviews, 120);
  assert.equal(await count(B, 'client_google_reviews', `client_id = '${A.sub}'`), 0, 'sharing is with Stamup only');
  await as(pg, A, 'select public.save_my_google_sharing(false)');
  for (const t of data) assert.equal(await count(ADMIN, t), 0, t);
  const rows = await as(pg, ADMIN, 'select * from public.admin_google_overview()');
  assert.equal(rows.length, 6);
  assert.equal(rows.find((r) => r.client_id === OFF.sub).connection_status, 'not_connected');
  await assert.rejects(as(pg, A, 'select * from public.admin_google_overview()'), /Forbidden/);
});

test('team members see no Google data and keep their loyalty access', async () => {
  for (const who of [STAFF, MANAGER]) {
    for (const t of TABLES) assert.equal(await count(who, t), 0, t);
    await assert.rejects(as(pg, who, 'select public.save_my_google_sharing(true)'), /feature_not_enabled/);
    await assert.rejects(as(pg, who, 'select public.client_request_google_module()'), /owner_required/);
    assert.equal(await count(who, 'butcher_profiles', `id = '${A.sub}'`), 1);
  }
});

test('paid module: enforced by the database, only the Super Admin switches it', async () => {
  await assert.rejects(as(pg, OFF, 'insert into public.client_feature_access (client_id, google_reviews) values ($1, true)', [OFF.sub]), /row-level security/);
  await assert.rejects(connect(OFF, 'acc-off', 't'), /feature_not_enabled/);
  await feature(B, false);
  for (const t of TABLES) assert.equal(await count(B, t), 0, t);
  await assert.rejects(saveReviews(loc[21], [review(9)]), /google_location_not_active/);
  await assert.rejects(server('select public.google_server_refresh_token($1)', [B.sub]), /google_access_not_active/);
  assert.equal(await one('service_role', 'select public.google_server_refresh_token($1, true)', [B.sub]), 'token-b');
  await feature(B, true); // switched back on: nothing was lost
  assert.equal(await count(B, 'client_google_reviews'), 2);
});

test('activation request: free, only once, and it activates nothing', async () => {
  const first = await one(OFF, 'select public.client_request_google_module()'), second = await one(OFF, 'select public.client_request_google_module()');
  assert.equal(first.already_requested, false); assert.equal(second.request_id, first.request_id);
  const rows = await as(pg, ADMIN, 'select credits_cost, credits_charged from public.client_credit_requests where client_id = $1', [OFF.sub]);
  assert.deepEqual(rows, [{ credits_cost: 0, credits_charged: false }]);
  assert.equal(await one(OFF, "select public.client_has_feature(auth.uid(), 'google_reviews')"), false);
  assert.equal((await one(A, 'select public.client_request_google_module()')).already_enabled, true);
});

test('a row cannot be attached to another shop’s business', async () => {
  await assert.rejects(pg.query("insert into public.client_google_reviews (client_id, location_id, google_review_id, star_rating, review_created_at, review_updated_at) values ($1, $2, 'x', 5, now(), now())", [A.sub, loc[21]]), /foreign key/);
  await assert.rejects(pg.query("insert into public.client_google_metrics_daily values ($1, $2, current_date, 'CALL_CLICKS', 1)", [A.sub, loc[21]]), /foreign key/);
});

test('synchronizing twice creates no duplicate, and a late answer does not replace a newer one', async () => {
  const total = await count(B, 'client_google_reviews');
  await saveReviews(loc[21], [review(1, { comment: 'Nouveau' }), review(1, { comment: 'Nouveau' })]);
  await saveReviews(loc[21], [review(1, { comment: 'Ancien' })], ago(1));
  assert.equal(await count(B, 'client_google_reviews'), total);
  assert.equal(await one(B, "select comment from public.client_google_reviews where google_review_id = 'r1'"), 'Nouveau');
  for (const value of [5, 9]) await server('select public.google_server_save_metrics($1, $2::jsonb)', [loc[21], JSON.stringify([{ metric_date: ago(2).slice(0, 10), metric: 'CALL_CLICKS', value }])]);
  assert.deepEqual((await as(pg, B, 'select value::int from public.client_google_metrics_daily')), [{ value: 9 }]);
  await server('select public.google_server_save_reputation($1, 4.7, 121)', [loc[21]]);
  assert.equal(await count(B, 'client_google_reputation_snapshots'), 1);
});

test('reviews deleted at Google disappear after a full synchronization', async () => {
  const start = new Date().toISOString();
  await saveReviews(loc[21], [review(1)]);
  assert.equal(await one('service_role', 'select public.google_server_remove_missing_reviews($1, $2)', [loc[21], start]), 1);
  assert.equal(await count(B, 'client_google_reviews'), 1);
});

test('impossible values are refused', async () => {
  await assert.rejects(saveReviews(loc[11], [review(50, { star_rating: 6 })]), /check constraint/);
  await assert.rejects(server('select public.google_server_save_metrics($1, $2::jsonb)', [loc[11], JSON.stringify([{ metric_date: ago(1).slice(0, 10), metric: 'INVENTED', value: 1 }])]), /check constraint/);
  await assert.rejects(server('select public.google_server_save_reputation($1, null, 10)', [loc[11]]), /check constraint/);
  await assert.rejects(server("insert into public.client_google_sync_logs (client_id, job, status, finished_at, error_code) values ($1, 'reviews', 'error', now(), 'Bearer ya29.secret')", [A.sub]), /check constraint/);
});

test('several businesses: one main one, and leaving a business deletes its data', async () => {
  assert.equal(await count(A, 'client_google_locations', 'is_primary'), 1);
  await as(pg, A, 'select public.save_my_google_locations($1, $2)', [[loc[11], loc[12]], loc[12]]);
  assert.equal(await one(A, 'select id from public.client_google_locations where is_primary'), loc[12]);
  await assert.rejects(as(pg, A, 'select public.save_my_google_locations($1, $2)', [[loc[11]], loc[12]]), /invalid_primary/);
  await as(pg, A, 'select public.save_my_google_locations($1, $2)', [[loc[11]], loc[11]]);
  assert.equal(await count(A, 'client_google_reviews', `location_id = '${loc[12]}'`), 0);
  assert.equal(await count(A, 'client_google_reviews', `location_id = '${loc[11]}'`), 3);
  await assert.rejects(saveReviews(loc[12], [review(1)]), /google_location_not_active/);
  assert.equal(await one(B, 'select is_selected and is_primary from public.client_google_locations'), true, 'a single business is selected automatically');
});

test('pages of reviews follow each other without repeats, even on equal dates', async () => {
  const same = ago(10);
  await saveReviews(loc[11], Array.from({ length: 25 }, (_, i) => review(100 + i, { review_created_at: same, star_rating: 4 })));
  const seen = []; let last = {};
  for (let i = 0; i < 10; i += 1) {
    const page = await as(pg, A, 'select * from public.google_reviews_page(p_before => $1, p_before_id => $2, p_limit => 7)', [last.review_created_at ?? null, last.id ?? null]);
    if (!page.length) break;
    seen.push(...page.map((r) => r.id)); last = page.at(-1);
  }
  assert.equal(seen.length, 28); assert.equal(new Set(seen).size, 28);
  assert.equal((await as(pg, A, 'select * from public.google_reviews_page(p_ratings => array[2])')).length, 1);
  assert.equal((await as(pg, A, 'select * from public.google_reviews_page(p_has_reply => true)')).length, 1);
  assert.equal((await as(pg, A, "select * from public.google_reviews_page(p_search => 'texte 2')")).length, 1);
  assert.equal((await as(pg, A, "select * from public.google_reviews_page(p_search => '%')")).length, 0, 'search characters are plain text');
});

test('manual and Google figures stay separate, and Google is used once connected', async () => {
  for (const who of [A, OFF]) await as(pg, ADMIN, "insert into public.client_google_reviews_metrics (client_id, report_month, rating, total_reviews) values ($1, '2026-12-01', 4.1, 50)", [who.sub]);
  const google = await one(A, 'select public.google_reputation_summary()');
  assert.equal(google.source, 'google'); assert.equal(google.average_rating, 4.6); assert.equal(google.total_reviews, 120);
  assert.equal((await one(OFF, 'select public.google_reputation_summary()')).source, 'none', 'module off: manual figures hidden as before');
  await feature(OFF, true);
  const manual = await one(OFF, 'select public.google_reputation_summary()');
  assert.equal(manual.source, 'manual'); assert.equal(manual.total_reviews, 50);
  await connect(OFF, 'acc-off', 'token-off');
  const waiting = await one(OFF, 'select public.google_reputation_summary()');
  assert.equal(waiting.source, 'google'); assert.equal(waiting.average_rating, null); assert.equal('response_rate' in waiting, false, 'no invented figure');
  assert.equal(await one(ADMIN, 'select total_reviews from public.client_google_reviews_metrics where client_id = $1', [A.sub]), 50);
});

test('a refused token asks the shop to connect again; another Google account starts from zero', async () => {
  const log = (await server("insert into public.client_google_sync_logs (client_id, job) values ($1, 'locations') returning id", [OFF.sub]))[0].id;
  await server("select public.google_server_finish_sync($1, 0, 1, 'invalid_grant')", [log]);
  assert.equal(await one(OFF, 'select status from public.client_google_connections'), 'reconnect_required');
  await assert.rejects(server('select public.google_server_refresh_token($1)', [OFF.sub]), /not_active/);
  await connect(OFF, 'acc-off', 'token-off-2');
  assert.equal(await one('service_role', 'select public.google_server_refresh_token($1)', [OFF.sub]), 'token-off-2');
  await saveLocations(OFF, [31]); await as(pg, OFF, 'select public.save_my_google_sharing(true)');
  await connect(OFF, 'acc-other', 'token-other');
  assert.equal(await count(OFF, 'client_google_locations'), 0);
  assert.equal(await one(OFF, 'select share_with_stamup from public.client_google_connections'), false);
  assert.equal((await pg.query('select count(*)::int n from vault.secrets')).rows[0].n, 3, 'no token left behind');
});

test('retention: Google data goes before 30 days, manual figures stay', async () => {
  await pg.query("update public.client_google_reviews set fetched_at = now() - interval '29 days 1 hour' where location_id = $1 and star_rating = 4", [loc[11]]);
  await pg.query("update public.client_google_locations set fetched_at = now() - interval '30 days' where id = $1", [loc[11]]);
  await pg.query('select public._google_purge_expired()');
  assert.equal(await count(A, 'client_google_reviews'), 3);
  assert.deepEqual((await as(pg, A, 'select title, is_selected from public.client_google_locations where id = $1', [loc[11]])), [{ title: null, is_selected: true }]);
  assert.equal((await pg.query("select count(*)::int n from cron.job where jobname = 'google-business-retention'")).rows[0].n, 1);
});

test('module off for 7 days deletes the data, for 14 days the token', async () => {
  await feature(B, false);
  await pg.query("update public.client_google_connections set deactivated_at = now() - interval '8 days' where client_id = $1", [B.sub]);
  await pg.query('select public._google_purge_expired()');
  assert.equal((await pg.query('select count(*)::int n from public.client_google_reviews where client_id = $1', [B.sub])).rows[0].n, 0);
  assert.equal(await one('service_role', 'select public.google_server_refresh_token($1, true)', [B.sub]), 'token-b', 'still there to be revoked at Google');
  await pg.query("update public.client_google_connections set deactivated_at = now() - interval '15 days' where client_id = $1", [B.sub]);
  await pg.query('select public._google_purge_expired()');
  assert.equal((await pg.query("select count(*)::int n from vault.secrets where secret = 'token-b'")).rows[0].n, 0);
  assert.equal(await one('service_role', 'select public.google_server_disconnect($1)', [A.sub]), true);
  assert.equal((await pg.query("select count(*)::int n from vault.secrets where secret = 'token-a'")).rows[0].n, 0);
  for (const t of TABLES.slice(0, 5)) assert.equal(await count(A, t), 0, t);
});

test('40,000 reviews: a page uses the index and stays fast through the security rules', async () => {
  const db = await openDatabase();
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data) select ('00000000-0000-4000-9000-' || lpad(n::text, 12, '0'))::uuid, n || '@v.local', jsonb_build_object('business_name', 'Volume ' || n, 'city', 'Nice') from generate_series(1, 20) n;
    insert into public.client_feature_access (client_id, google_reviews) select id, true from auth.users;
    insert into public.client_google_connections (client_id, google_account_id) select id, email from auth.users;
    insert into public.client_google_locations (client_id, connection_id, google_account_name, google_location_name, is_selected, is_primary) select client_id, id, 'accounts/1', 'locations/1', true, true from public.client_google_connections;
    insert into public.client_google_reviews (client_id, location_id, google_review_id, star_rating, review_created_at, review_updated_at)
      select client_id, id, 'v' || n, 1 + n % 5, now() - n * interval '1 hour', now() from public.client_google_locations, generate_series(1, 2000) n;
    analyze;`);
  const who = { sub: '00000000-0000-4000-9000-000000000007' }, where = `client_id = '${who.sub}'`;
  const plan = (await as(db, who, `explain select * from public.client_google_reviews where ${where} order by review_created_at desc, id desc limit 20`)).map((r) => r['QUERY PLAN']).join('\n');
  assert.match(plan, /Index Scan using client_google_reviews_page/); assert.doesNotMatch(plan, /Sort|Seq Scan on client_google_reviews/);
  const start = performance.now();
  for (let i = 0; i < 20; i += 1) assert.equal((await as(db, who, 'select * from public.google_reviews_page(p_before => $1)', [ago(40)])).length, 20);
  assert.ok((performance.now() - start) / 20 < 100, 'under 100 ms a page');
  assert.equal((await as(db, who, 'select count(*)::int n from public.client_google_reviews'))[0].n, 2000);
});

// ---------- What already existed ----------
const PICTURE = `select 'fn' k, p.oid::regprocedure::text n, md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text, '') v from pg_proc p where p.pronamespace = 'public'::regnamespace
  union all select 'policy', tablename || '.' || policyname, concat_ws('|', cmd, roles::text, qual, with_check) from pg_policies where schemaname = 'public'
  union all select 'column', table_name || '.' || column_name, concat_ws('|', data_type, is_nullable, column_default) from information_schema.columns where table_schema = 'public'
  union all select 'grant', table_name || '.' || grantee, string_agg(privilege_type, ',' order by privilege_type) from information_schema.role_table_grants where table_schema = 'public' group by 1, 2
  union all select 'index', indexname, indexdef from pg_indexes where schemaname = 'public'
  union all select 'trigger', tgrelid::regclass || '.' || tgname, pg_get_triggerdef(oid) from pg_trigger where not tgisinternal
  union all select 'job', jobname, schedule || command from cron.job order by 1, 2`;

test('the migration changes nothing that existed, runs twice, and its rollback restores the same database', async () => {
  const db = await openDatabase({ until: FILE }), picture = async () => new Map((await db.query(PICTURE)).rows.map((r) => [`${r.k} ${r.n}`, r.v]));
  const old = await picture();
  const sql = await migration(FILE);
  await db.exec(sql); await db.exec(sql);
  const now = await picture();
  for (const [k, v] of old) assert.equal(now.get(k), v, k);
  assert.ok(now.size > old.size);
  await db.exec(await readFile(new URL(`../../supabase/rollback/${FILE.replace('.sql', '.down.sql')}`, import.meta.url), 'utf8'));
  assert.deepEqual(await picture(), old);
  await db.exec(sql); // and it can be installed again
});

test('existing review and loyalty functions still work', async () => {
  await pg.query("insert into public.loyalty_programs (establishment_id, name, status) values ($1, 'Carte', 'active') on conflict do nothing", [A.sub]);
  const url = 'https://g.page/r/test/review';
  assert.equal((await one(A, 'select public.save_my_loyalty_features(3, 90, false, 100, true, $1, 2)', [url])).ok, true);
  assert.equal(await one(A, 'select google_review_url from public.butcher_profiles where id = auth.uid()'), url);
  assert.equal((await one(A, 'select public.client_request_google_review_setup()')).ok, true);
  await as(pg, ADMIN, 'select public.admin_set_google_review_url($1, $2)', [A.sub, url]);
  assert.equal(await count(A, 'client_google_reviews_metrics'), 1);
  assert.equal(await count(A, 'loyalty_programs'), 1);
});
