// Google sign-in, from the button to the disconnection. Run: npm run test:db
// The real function code (supabase/functions/_shared/google-oauth.ts) runs on the in-memory database. Only Google is simulated.
import test, { before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { as, migration, openDatabase } from './harness.mjs';
import * as oauth from '../../supabase/functions/_shared/google-oauth.ts';

const FILE = '20261217090000_google_oauth.sql', STEP2 = '20261216090000_google_business_profile.sql';
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [A, B, OFF, STAFF, ADMIN] = [1, 2, 3, 4, 5].map((n) => ({ sub: id(n), email: `u${n}@test.local` }));
ADMIN.app_metadata = { role: 'platform_admin' };
const ENV = { GOOGLE_CLIENT_ID: 'test.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'client-secret-value', GOOGLE_REDIRECT_URI: 'https://stamup.app/loyalty/google/callback/', GOOGLE_CRON_SECRET: 'cron-secret-of-the-test-database' };
let pg, env, google, mails;

// ---------- Simulated Google: checks PKCE, secret, address, single use; a revocation ends every token of the account ----------
function fakeGoogle() {
  const g = { codes: new Map(), tokens: new Map(), access: new Map(), businesses: {}, reviews: {}, metrics: {}, apiError: null, reviewsError: null, metricsError: null, puts: [], putError: false, beforeReply: null, calls: [], down: false, n: 0 };
  const access = (account) => { const t = `access-${++g.n}`; g.access.set(t, account); return t; };
  g.authorize = (url, account, { scope, email = `${account}@gmail.test` } = {}) => {
    const q = new URL(url).searchParams, code = `code-${++g.n}`;
    g.codes.set(code, { account, email, challenge: q.get('code_challenge'), redirect: q.get('redirect_uri'), scope: scope ?? q.get('scope') });
    return { state: q.get('state'), code };
  };
  g.revokeAccount = (account) => { for (const [t, v] of g.tokens) if (v.account === account) g.tokens.delete(t); };
  // Business Profile: each access token lists the businesses of its own Google account, one per page.
  const api = (url, init) => {
    const answer = (data, status = 200) => new Response(JSON.stringify(data), { status }), u = new URL(url);
    const account = g.access.get(init.headers.Authorization.replace('Bearer ', ''));
    g.calls.push({ url });
    if (g.down) throw new TypeError('network');
    if (g.apiError) return answer({ error: { code: g.apiError[0], details: g.apiError[1] } }, g.apiError[0]);
    const owns = (place) => Object.values(g.businesses[account] ?? {}).flat().some((l) => l.name === place);
    const single = u.host === 'mybusiness.googleapis.com' && u.pathname.match(/(locations\/\d+)\/reviews\/([^/]+)$/);
    if (single) { const r = g.reviews[single[1]].find((x) => x.reviewId === single[2]); g.beforeReply?.(r); return r ? answer(r) : answer({}, 404); }
    if (u.host === 'mybusiness.googleapis.com') {
      const [, parent, place] = u.pathname.match(/^\/v4\/(accounts\/\d+)\/(locations\/\d+)\/reviews$/);
      if (g.reviewsError) return answer({ error: { code: g.reviewsError[0], details: g.reviewsError[1] } }, g.reviewsError[0]);
      if (!owns(place) || !g.businesses[account][parent]) return answer({ error: { code: 403 } }, 403);
      const list = g.reviews[place] ?? [], from = Number(u.searchParams.get('pageToken') || 0);
      return answer(list.length ? { reviews: list.slice(from, from + 2), averageRating: 4.5, totalReviewCount: list.length, ...(from + 2 < list.length ? { nextPageToken: String(from + 2) } : {}) } : {});
    }
    if (u.host === 'businessprofileperformance.googleapis.com') {
      const place = u.pathname.match(/^\/v1\/(locations\/\d+):fetchMultiDailyMetricsTimeSeries$/)[1];
      assert.equal(u.searchParams.getAll('dailyMetrics').length, 7); assert.ok(u.searchParams.get('dailyRange.start_date.year') && u.searchParams.get('dailyRange.end_date.day'));
      if (g.metricsError) return answer({ error: { code: g.metricsError[0], details: g.metricsError[1] } }, g.metricsError[0]);
      if (!owns(place)) return answer({ error: { code: 403 } }, 403);
      return answer({ multiDailyMetricTimeSeries: [{ dailyMetricTimeSeries: Object.entries(g.metrics[place] ?? {}).map(([dailyMetric, datedValues]) => ({ dailyMetric, timeSeries: { datedValues } })) }] });
    }
    const groups = g.businesses[account] ?? {}, name = u.pathname.match(/^\/v1\/(accounts\/\d+)\/locations$/)?.[1];
    const all = name ? groups[name] : Object.keys(groups).map((n) => ({ name: n })), page = Number(u.searchParams.get('pageToken') || 0);
    if (!all) return answer({ error: { code: 403 } }, 403);
    return answer({ [name ? 'locations' : 'accounts']: all.length ? [all[page]] : undefined, ...(page + 1 < all.length ? { nextPageToken: String(page + 1) } : {}) });
  };
  g.fetch = async (url, init) => {
    if (init.method === 'GET') return api(url, init);
    if (init.method === 'PUT') {
      const [, place, id] = url.match(/^https:\/\/mybusiness\.googleapis\.com\/v4\/accounts\/\d+\/(locations\/\d+)\/reviews\/([^/]+)\/reply$/);
      g.puts.push({ place, id, comment: JSON.parse(init.body).comment });
      if (g.down || g.putError) return new Response('{}', { status: 500 });
      g.reviews[place].find((r) => r.reviewId === id).reviewReply = { comment: JSON.parse(init.body).comment, updateTime: new Date().toISOString() };
      return new Response('{}', { status: 200 });
    }
    const f = Object.fromEntries(init.body), answer = (data, status = 200) => new Response(JSON.stringify(data), { status });
    g.calls.push({ url, ...f });
    if (g.down) throw new TypeError('network');
    if (url.endsWith('/revoke')) {
      const t = g.tokens.get(f.token); if (!t) return answer({ error: 'invalid_token' }, 400);
      g.revokeAccount(t.account); return answer({});
    }
    if (f.client_secret !== ENV.GOOGLE_CLIENT_SECRET) return answer({ error: 'invalid_client' }, 401);
    if (f.grant_type === 'refresh_token') return g.tokens.has(f.refresh_token) ? answer({ access_token: access(g.tokens.get(f.refresh_token).account), expires_in: 3599, scope: g.tokens.get(f.refresh_token).scope }) : answer({ error: 'invalid_grant' }, 400);
    const c = g.codes.get(f.code); g.codes.delete(f.code);
    if (!c || c.redirect !== f.redirect_uri || createHash('sha256').update(f.code_verifier).digest('base64url') !== c.challenge) return answer({ error: 'invalid_grant' }, 400);
    const refresh_token = `refresh-${++g.n}`; g.tokens.set(refresh_token, c);
    const claims = { iss: 'https://accounts.google.com', aud: ENV.GOOGLE_CLIENT_ID, sub: c.account, email: c.email, exp: Date.now() / 1000 + 3600, ...g.claims };
    return answer({ access_token: `access-${++g.n}`, refresh_token, expires_in: 3599, scope: c.scope, id_token: `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x` });
  };
  return g;
}

// ---------- The functions as Supabase runs them ----------
const rpc = async (name, args) => {
  const keys = Object.keys(args), call = `public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')})`;
  if (name === 'google_server_reviews_due') return (await as(pg, 'service_role', `select * from ${call} r`, Object.values(args))).map((x) => x.r);
  const rows = await as(pg, 'service_role', name.endsWith('_to_check') ? `select * from ${call}` : `select ${call} r`, Object.values(args));
  return name.endsWith('_to_check') ? rows : rows[0].r;
};
const run = async (action, who, body = {}, cronSecret = null) => {
  try { return await oauth[action]({ email: async (to, subject, heading, text) => { mails.push({ to, subject, heading, text }); return true; }, mayRead: async () => (await as(pg, who, 'select public._google_may_read() r'))[0].r, env: (k) => env[k], fetch: google.fetch, rpc, userId: who?.sub ?? null, isAdmin: async () => who === ADMIN, cronSecret, body }); }
  catch (error) { return { error: oauth.refusal(error).code, http: oauth.refusal(error).status }; }
};
const connect = async (who, account, options) => run('callback', who, google.authorize((await run('start', who)).url, account, options));
const row = async (who) => (await pg.query('select * from public.client_google_connections where client_id = $1', [who.sub])).rows[0];
const secrets = async () => (await pg.query('select secret from vault.secrets order by secret')).rows.map((r) => r.secret);
const feature = (who, on) => as(pg, ADMIN, 'insert into public.client_feature_access (client_id, google_reviews) values ($1, $2) on conflict (client_id) do update set google_reviews = excluded.google_reviews', [who.sub, on]);
const overview = async (who) => (await as(pg, ADMIN, 'select * from public.admin_google_overview()')).find((r) => r.client_id === who.sub);

before(async () => {
  pg = await openDatabase();
  for (const u of [A, B, OFF, STAFF, ADMIN]) await pg.query('insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values ($1, $2, $3, $4)', [u.sub, u.email, { business_name: u.email, city: 'Nice' }, u.app_metadata ?? {}]);
  await pg.query("insert into public.client_staff_members (owner_client_id, staff_user_id, email, full_name, role) values ($1, $2, $3, 'Équipe', 'manager')", [A.sub, STAFF.sub, STAFF.email]);
});
beforeEach(async () => {
  env = { ...ENV }; google = fakeGoogle(); mails = [];
  await pg.exec('delete from public.client_google_connections; delete from public.client_google_oauth_states');
  await feature(A, true); await feature(B, true); await feature(OFF, false);
});

test('successful authorization: right address, PKCE, token only in Vault, visible to both dashboards', async () => {
  const { url } = await run('start', A), q = new URL(url).searchParams;
  assert.equal(new URL(url).origin + new URL(url).pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(q.get('redirect_uri'), ENV.GOOGLE_REDIRECT_URI); assert.equal(q.get('response_type'), 'code');
  assert.ok(q.get('scope').split(' ').includes('https://www.googleapis.com/auth/business.manage'));
  assert.equal(q.get('access_type'), 'offline'); assert.equal(q.get('prompt'), 'consent select_account'); assert.equal(q.get('code_challenge_method'), 'S256');
  const saved = (await pg.query('select * from public.client_google_oauth_states')).rows[0];
  assert.notEqual(saved.state_hash, q.get('state'), 'only a hash of state is stored');
  assert.ok(!url.includes(saved.code_verifier) && !url.includes(ENV.GOOGLE_CLIENT_SECRET), 'the verifier and the secret stay on the server');
  assert.deepEqual(await run('callback', A, google.authorize(url, 'acc-a')), { result: 'connected' });
  assert.deepEqual(await secrets(), [...google.tokens.keys()]);
  const s = await run('status', A);
  assert.equal(s.status, 'connected'); assert.equal(s.account_email, 'acc-a@gmail.test');
  const line = await overview(A);
  assert.equal(line.connection_status, 'connected'); assert.equal(line.module_enabled, true); assert.ok(line.connected_at);
  assert.equal((await pg.query("select count(*)::int n from public.loyalty_audit_logs where event_type = 'google_connected' and establishment_id = $1", [A.sub])).rows[0].n, 1);
});

test('no answer ever contains a token, a code, the verifier or the secret', async () => {
  const answers = [await run('start', A)];
  answers.push(await run('callback', A, google.authorize(answers[0].url, 'acc-a')));
  for (const a of ['status', 'refresh', 'locations', 'disconnect']) answers.push(await run(a, A));
  answers.push(await run('status', ADMIN, { scope: 'admin' }), await run('refresh', null, {}, ENV.GOOGLE_CRON_SECRET), await run('callback', A, { state: 'x', code: 'y' }));
  assert.doesNotMatch(JSON.stringify(answers), /refresh-\d|access-\d|code-\d|client-secret|cron-secret|verifier/);
});

test('cancelled authorization: nothing is saved and an existing connection stays', async () => {
  const { url } = await run('start', A);
  assert.deepEqual(await run('callback', A, { state: new URL(url).searchParams.get('state'), error: 'access_denied' }), { result: 'cancelled' });
  assert.equal(await row(A), undefined); assert.equal(google.calls.length, 0);
  await connect(A, 'acc-a');
  const again = await run('start', A);
  await run('callback', A, { state: new URL(again.url).searchParams.get('state'), error: 'access_denied' });
  assert.equal((await run('status', A)).status, 'connected');
});

test('state: unknown, used twice, expired or replaced by a newer attempt is refused before any call to Google', async () => {
  assert.equal((await run('callback', A, { state: 'invented', code: 'c' })).error, 'invalid_state');
  assert.equal((await run('callback', A, { code: 'c' })).error, 'invalid_state');
  const first = google.authorize((await run('start', A)).url, 'acc-a');
  await run('start', A);
  assert.equal((await run('callback', A, first)).error, 'invalid_state');
  const late = google.authorize((await run('start', A)).url, 'acc-a');
  await pg.exec("update public.client_google_oauth_states set expires_at = now() - interval '1 second'");
  assert.equal((await run('callback', A, late)).error, 'invalid_state');
  assert.equal(google.calls.length, 0);
  const good = google.authorize((await run('start', A)).url, 'acc-a');
  assert.equal((await run('callback', A, good)).result, 'connected');
  assert.equal((await run('callback', A, good)).error, 'invalid_state');
});

test('merchant isolation: another shop cannot finish, see or end a connection', async () => {
  const answer = google.authorize((await run('start', A)).url, 'acc-b');
  assert.equal((await run('callback', B, answer)).error, 'invalid_state', 'a link started by A cannot attach B’s Google account');
  assert.equal(await row(A), undefined); assert.equal(await row(B), undefined);
  await connect(A, 'acc-a');
  assert.equal((await run('status', B, { client_id: A.sub, p_client_id: A.sub })).status, 'not_connected', 'the shop comes from the session, not from the request');
  await run('disconnect', B, { client_id: A.sub });
  assert.equal((await row(A)).status, 'connected');
  for (const who of [A, B, ADMIN, 'anon']) await assert.rejects(as(pg, who, 'select * from public.client_google_oauth_states'), /permission denied/);
  await assert.rejects(as(pg, 'service_role', 'select * from public.client_google_oauth_states'), /permission denied/);
});

test('paid module, owner and sign-in are checked by every function', async () => {
  for (const action of ['start', 'callback', 'status', 'refresh', 'locations', 'disconnect']) {
    assert.deepEqual(await run(action, OFF), { error: 'feature_not_enabled', http: 403 }, action);
    assert.deepEqual(await run(action, STAFF), { error: 'owner_required', http: 403 }, action);
    assert.deepEqual(await run(action, null), { error: 'auth_required', http: 401 }, action);
  }
  assert.equal(google.calls.length, 0);
});

test('module switched off while the shop is on Google’s page: nothing is saved', async () => {
  const answer = google.authorize((await run('start', A)).url, 'acc-a');
  await feature(A, false);
  assert.equal((await run('callback', A, answer)).error, 'feature_not_enabled');
  await feature(A, true);
  const second = google.authorize((await run('start', A)).url, 'acc-a'), real = google.fetch;
  google.fetch = async (...x) => { const r = await real(...x); if (x[0].endsWith('/token')) await feature(A, false); return r; };
  assert.equal((await run('callback', A, second)).error, 'feature_not_enabled');
  assert.equal(await row(A), undefined); assert.equal(google.tokens.size, 0, 'the access just given is revoked');
});

test('expired access token: a new one is requested automatically; the shop and the Super Admin see no difference', async () => {
  await connect(A, 'acc-a');
  const d = { env: (k) => env[k], fetch: google.fetch, rpc };
  const first = await oauth.accessToken(d, A.sub), second = await oauth.accessToken(d, A.sub);
  assert.match(first, /^access-/); assert.notEqual(first, second);
  assert.equal((await run('refresh', A)).status, 'connected');
  assert.ok((await row(A)).last_checked_at);
});

test('permission revoked at Google: seen within the hour, shown as expired on both sides, and reconnecting repairs it', async () => {
  await connect(A, 'acc-a'); google.revokeAccount('acc-a');
  assert.equal((await run('status', A)).status, 'connected', 'checked less than an hour ago');
  await pg.exec("update public.client_google_connections set connected_at = now() - interval '2 hours'");
  const s = await run('status', A);
  assert.equal(s.status, 'reconnect_required'); assert.equal(s.last_error_code, 'invalid_grant');
  const line = await overview(A); assert.equal(line.connection_status, 'reconnect_required'); assert.equal(line.last_error_code, 'invalid_grant');
  assert.equal((await connect(A, 'acc-a')).result, 'connected');
  assert.equal((await overview(A)).last_error_code, null); assert.deepEqual(await secrets(), [...google.tokens.keys()]);
});

test('Google unreachable or wrong platform settings: recorded, but the shop is not asked to reconnect', async () => {
  await connect(A, 'acc-a');
  google.down = true; await run('refresh', A);
  assert.equal((await row(A)).status, 'connected'); assert.equal((await overview(A)).last_error_code, 'google_unavailable');
  google.down = false; env.GOOGLE_CLIENT_SECRET = 'wrong'; await run('refresh', A);
  assert.equal((await row(A)).status, 'connected'); assert.equal((await overview(A)).last_error_code, 'invalid_client');
  env = { ...ENV }; await run('refresh', A);
  assert.equal((await overview(A)).last_error_code, null);
});

test('a late refusal of the old token does not break a new connection', async () => {
  await connect(A, 'acc-a');
  const old = await rpc('google_server_connection', { p_client_id: A.sub });
  await connect(A, 'acc-a');
  await rpc('google_server_token_checked', { p_client_id: A.sub, p_connected_at: old.connected_at, p_error_code: 'invalid_grant' });
  assert.equal((await row(A)).status, 'connected');
});

test('box unticked on Google’s page, wrong code or foreign identity: refused, nothing saved', async () => {
  assert.equal((await connect(A, 'acc-a', { scope: 'openid email' })).error, 'scope_missing');
  const answer = google.authorize((await run('start', A)).url, 'acc-a');
  assert.equal((await run('callback', A, { ...answer, code: 'stolen' })).error, 'invalid_grant');
  google.claims = { aud: 'someone-else.apps.googleusercontent.com' };
  assert.equal((await connect(A, 'acc-a')).error, 'invalid_identity');
  assert.equal(await row(A), undefined);
});

test('disconnection: access ended at Google, then connection, data and token deleted', async () => {
  await connect(A, 'acc-a');
  assert.deepEqual(await run('disconnect', A), { result: 'disconnected', google_access: 'revoked' });
  assert.equal(google.tokens.size, 0); assert.equal(await row(A), undefined); assert.deepEqual(await secrets(), []);
  assert.equal((await run('status', A)).status, 'not_connected'); assert.equal((await overview(A)).connection_status, 'not_connected');
  assert.equal((await run('disconnect', A)).result, 'disconnected', 'twice is harmless');
  await connect(A, 'acc-a'); google.down = true;
  assert.equal((await run('disconnect', A)).google_access, 'failed', 'Google unreachable: deleted here, and the shop is told');
  assert.equal(await row(A), undefined); assert.deepEqual(await secrets(), []);
});

test('one Google account for two shops: disconnecting one keeps the other', async () => {
  await connect(A, 'owner-of-both'); await connect(B, 'owner-of-both');
  assert.equal((await run('disconnect', A)).google_access, 'kept');
  assert.equal((await run('refresh', B)).status, 'connected');
  assert.equal((await run('disconnect', B)).google_access, 'revoked'); assert.equal(google.tokens.size, 0);
});

test('another Google account: the access of the previous one is ended', async () => {
  await connect(A, 'acc-old'); await connect(A, 'acc-new');
  assert.deepEqual([...google.tokens.values()].map((t) => t.account), ['acc-new']);
  assert.equal((await row(A)).google_account_email, 'acc-new@gmail.test'); assert.equal((await secrets()).length, 1);
});

test('hourly job: needs its secret, checks old connections, revokes modules off for 7 days, and one failure stops nobody', async () => {
  for (const secret of ['', 'wrong', 'undefined']) assert.equal((await run('refresh', A, {}, secret)).error, 'forbidden');
  env.GOOGLE_CRON_SECRET = ''; assert.equal((await run('refresh', null, {}, '')).error, 'forbidden'); env = { ...ENV };
  await connect(A, 'acc-a'); await connect(B, 'acc-b'); await feature(OFF, true); await connect(OFF, 'acc-off');
  assert.deepEqual(await run('refresh', null, {}, ENV.GOOGLE_CRON_SECRET), { checked: 0, failed: 0, revoked: 0 });
  await pg.exec("update public.client_google_connections set connected_at = now() - interval '2 days'");
  google.revokeAccount('acc-a'); await feature(OFF, false);
  await pg.query("update public.client_google_connections set deactivated_at = now() - interval '8 days' where client_id = $1", [OFF.sub]);
  await pg.query('select public._google_purge_expired()');
  assert.deepEqual(await run('refresh', null, {}, ENV.GOOGLE_CRON_SECRET), { checked: 1, failed: 1, revoked: 1 });
  assert.equal((await row(A)).status, 'reconnect_required'); assert.equal((await row(B)).status, 'connected'); assert.equal(await row(OFF), undefined);
  assert.deepEqual([...google.tokens.values()].map((t) => t.account), ['acc-b']);
});

test('settings missing: "configuration_required", and only the Super Admin learns which ones', async () => {
  for (const name of ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI']) {
    env = { ...ENV, [name]: ' ' };
    assert.deepEqual(await run('status', A), { status: 'configuration_required' });
    assert.equal((await run('start', A)).error, 'configuration_required');
    assert.deepEqual(await run('status', ADMIN, { scope: 'admin' }), { configured: false, missing: [name], project_number: null, redirect_uri: name === 'GOOGLE_REDIRECT_URI' ? null : ENV.GOOGLE_REDIRECT_URI });
  }
  env = { ...ENV };
  assert.deepEqual(await run('status', ADMIN, { scope: 'admin' }), { configured: true, missing: [], project_number: null, redirect_uri: ENV.GOOGLE_REDIRECT_URI });
  assert.equal((await run('status', A, { scope: 'admin' })).error, 'forbidden');
  env.GOOGLE_REDIRECT_URI = 'http://stamup.app/loyalty/google/callback/'; assert.equal((await run('start', A)).error, 'configuration_required', 'https only');
  assert.equal(google.calls.length, 0);
});

test('browsers cannot call the server functions; each Edge Function runs the tested code', async () => {
  const fns = (await pg.query("select oid::regprocedure::text f from pg_proc where pronamespace = 'public'::regnamespace and proname like 'google\\_server\\_%'")).rows;
  assert.ok(fns.length === 29);
  for (const { f } of fns) for (const role of ['anon', 'authenticated']) assert.equal((await pg.query('select has_function_privilege($1, $2, $3) x', [role, f, 'execute'])).rows[0].x, false, `${role} ${f}`);
  const dir = new URL('../../supabase/functions/', import.meta.url), config = await readFile(new URL('../config.toml', dir), 'utf8');
  for (const [name, action] of Object.entries({ 'google-oauth-start': 'start', 'google-oauth-callback': 'callback', 'google-token-refresh': 'refresh', 'google-connection-status': 'status', 'google-disconnect': 'disconnect', 'google-locations': 'locations', 'google-statistics': 'statistics' })) {
    assert.ok((await readFile(new URL(`${name}/index.ts`, dir), 'utf8')).includes(`serve(${action});`), name);
    assert.ok(config.includes(`[functions.${name}]\nverify_jwt = false`), name);
  }
  assert.equal((await readdir(dir)).filter((f) => f.startsWith('google-')).length, 7);
});

test('migration: changes only its own objects, runs twice, and its rollback restores the previous database', async () => {
  const db = await openDatabase({ until: FILE });
  const picture = async () => (await db.query(`select p.oid::regprocedure::text n, md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text, '') v from pg_proc p where p.pronamespace = 'public'::regnamespace
    union all select table_name || '.' || column_name, data_type from information_schema.columns where table_schema = 'public' union all select jobname, command from cron.job
    union all select tablename || policyname, qual from pg_policies union all select indexname, indexdef from pg_indexes where schemaname = 'public' order by 1, 2`)).rows;
  const old = await picture(), sql = await migration(FILE), down = (f) => readFile(new URL(`../../supabase/rollback/${f.replace('.sql', '.down.sql')}`, import.meta.url), 'utf8');
  await db.exec(sql); await db.exec(sql);
  const now = new Map((await picture()).map((r) => [r.n, r.v]));
  for (const r of old) assert.equal(now.get(r.n), r.v, r.n);
  await db.exec(await down(FILE));
  assert.deepEqual(await picture(), old);
  await db.exec(sql); await db.exec(await down(FILE)); await db.exec(await down(STEP2)); // both, in order
  assert.equal((await db.query("select count(*)::int n from pg_proc where pronamespace = 'public'::regnamespace and proname like '%google\\_server%'")).rows[0].n, 0);
});

// ---------- Businesses of the Google account ----------
const place = (n, title, extra = {}) => ({ name: `locations/${n}`, title, storefrontAddress: { addressLines: ['1 rue de France'], postalCode: '06000', locality: 'Nice' }, metadata: { hasVoiceOfMerchant: true, placeId: `p${n}` }, ...extra });
const QUOTA_ZERO = [429, [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'RATE_LIMIT_EXCEEDED', metadata: { quota_limit_value: '0' } }]];
const later = () => pg.exec("update public.client_google_sync_logs set started_at = started_at - interval '20 minutes'; update public.client_google_connections set connected_at = connected_at - interval '30 minutes'");
const titles = (s) => s.locations.map((l) => l.title);

test('businesses: every account and page is read, a single one is chosen automatically, several wait for a choice', async () => {
  google.businesses = { 'acc-a': { 'accounts/1': [place(11, 'Boucherie')] }, 'acc-b': { 'accounts/2': [place(21, 'Bar'), place(22, 'Café')], 'accounts/3': [place(22, 'Café'), place(23, 'Traiteur', { storefrontAddress: undefined, metadata: {}, serviceArea: { businessType: 'CUSTOMER_LOCATION_ONLY', places: { placeInfos: [{ placeName: 'Nice' }, { placeName: 'Cannes' }] } } })] } };
  await connect(A, 'acc-a'); await connect(B, 'acc-b');
  assert.equal((await run('status', A)).synced_at, null, 'nothing is invented before the first synchronization');
  const a = await run('locations', A), b = await run('locations', B);
  assert.deepEqual(titles(a), ['Boucherie']); assert.ok(a.synced_at); assert.equal(a.sync_error, null);
  assert.equal(a.locations[0].address, '1 rue de France, 06000 Nice'); assert.ok(a.locations[0].is_primary && a.locations[0].is_verified);
  assert.deepEqual(titles(b), ['Bar', 'Café', 'Traiteur']); assert.ok(b.locations.every((l) => !l.is_selected));
  assert.equal(b.locations[2].address, 'Nice, Cannes'); assert.equal(b.locations[2].is_verified, false);
  await as(pg, B, 'select public.save_my_google_locations($1, $2)', [[b.locations[1].id], b.locations[1].id]);
  assert.deepEqual((await run('status', B)).locations.filter((l) => l.is_primary).map((l) => l.title), ['Café']);
});

test('businesses: a shop can neither see, choose nor refresh those of another shop', async () => {
  google.businesses = { 'acc-a': { 'accounts/1': [place(11, 'Boucherie')] }, 'acc-b': { 'accounts/2': [place(21, 'Bar')] } };
  await connect(A, 'acc-a'); await connect(B, 'acc-b');
  const a = await run('locations', A);
  assert.deepEqual(titles(await run('locations', B, { client_id: A.sub })), ['Bar'], 'the shop named in the request is ignored');
  await assert.rejects(as(pg, B, 'select public.save_my_google_locations($1, $2)', [[a.locations[0].id], a.locations[0].id]), /location_not_found/);
  assert.deepEqual((await as(pg, B, 'select title from public.client_google_locations')).map((r) => r.title), ['Bar']);
  for (const who of [A, 'anon']) await assert.rejects(as(pg, who, 'select * from public.admin_google_locations()'), /Forbidden|permission denied/);
});

test('API approval pending, API off, no permission, overload, silence: each has its own code and the connection stays', async () => {
  google.businesses = { 'acc-a': { 'accounts/1': [place(11, 'Boucherie')] } };
  await connect(A, 'acc-a'); await run('locations', A);
  for (const [error, code] of [[QUOTA_ZERO, 'api_approval_pending'], [[429, [{ reason: 'RATE_LIMIT_EXCEEDED', metadata: { quota_limit_value: '300' } }]], 'google_rate_limited'],
    [[403, [{ reason: 'SERVICE_DISABLED' }]], 'api_disabled'], [[403, []], 'permission_denied'], [[503, []], 'google_unavailable']]) {
    await later(); google.apiError = error;
    const s = await run('locations', A);
    assert.equal(s.sync_error, code); assert.equal(s.status, 'connected'); assert.deepEqual(titles(s), ['Boucherie'], 'what was known stays'); assert.ok(s.synced_at);
  }
  await later(); google.apiError = null;
  assert.equal((await run('locations', A)).sync_error, null);
});

test('permission missing at Google: the shop must connect again', async () => {
  await connect(A, 'acc-a'); google.apiError = [403, [{ reason: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' }]];
  assert.equal((await run('locations', A)).status, 'reconnect_required');
  assert.deepEqual(await run('locations', A), { error: 'google_access_not_active', http: 409 });
});

test('synchronization: not more than every 15 minutes, 1 minute after a failure, and never for a shop without connection', async () => {
  assert.deepEqual(await run('locations', A), { error: 'google_not_connected', http: 409 });
  google.businesses = { 'acc-a': { 'accounts/1': [] } }; await connect(A, 'acc-a');
  const empty = await run('locations', A); assert.deepEqual(empty.locations, []); assert.ok(empty.synced_at);
  const calls = google.calls.length;
  assert.deepEqual(await run('locations', A), { error: 'sync_too_soon', http: 429 }); assert.equal(google.calls.length, calls);
  await later(); google.apiError = QUOTA_ZERO; await run('locations', A);
  assert.equal((await run('locations', A)).error, 'sync_too_soon');
});

test('another Google account connected during a synchronization: the old answer is thrown away', async () => {
  google.businesses = { 'acc-a': { 'accounts/1': [place(11, 'Boucherie')] }, 'acc-b': { 'accounts/2': [place(21, 'Bar')] } };
  await connect(A, 'acc-a');
  const real = google.fetch; let once = true;
  google.fetch = async (...x) => { const r = await real(...x); if (once && x[0].includes('/locations')) { once = false; await connect(A, 'acc-b'); } return r; };
  await run('locations', A);
  assert.deepEqual((await run('status', A)).locations, []);
  assert.deepEqual(titles(await run('locations', A)), ['Bar']);
});

test('Super Admin: sees the state of each shop, can refresh and disconnect it, but not replace its own connection', async () => {
  google.businesses = { 'acc-a': { 'accounts/1': [place(11, 'Boucherie')] } };
  await connect(A, 'acc-a');
  assert.deepEqual(titles(await run('locations', ADMIN, { client_id: A.sub })), ['Boucherie']);
  const seen = (await as(pg, ADMIN, 'select * from public.admin_google_locations()')).find((r) => r.client_id === A.sub).state;
  assert.deepEqual(titles(seen), ['Boucherie']); assert.ok(seen.synced_at);
  assert.equal((await run('start', ADMIN, { client_id: A.sub })).error, 'connected_by_shop');
  assert.equal((await run('disconnect', ADMIN, { client_id: A.sub })).google_access, 'revoked');
  assert.equal(await row(A), undefined); assert.equal(google.tokens.size, 0); assert.deepEqual(await secrets(), []);
  assert.equal((await pg.query("select actor_id from public.loyalty_audit_logs where event_type = 'google_disconnected' order by created_at desc limit 1")).rows[0].actor_id, ADMIN.sub);
});

test('hourly job: also refreshes the businesses, and a pending approval does not count as a broken connection', async () => {
  await connect(A, 'acc-a'); await connect(B, 'acc-b'); google.apiError = QUOTA_ZERO;
  await pg.exec("update public.client_google_connections set connected_at = now() - interval '2 days'");
  assert.deepEqual(await run('refresh', null, {}, ENV.GOOGLE_CRON_SECRET), { checked: 2, failed: 0, revoked: 0 });
  assert.equal((await run('status', A)).sync_error, 'api_approval_pending');
});

test('settings: only the exact return page is accepted, and the project number is shown to the Super Admin', async () => {
  for (const wrong of ['https://stamup.app/loyalty/google/callback', 'https://www.stamup.app/loyalty/google/callback/', 'https://x.supabase.co/functions/v1/google-oauth-callback']) {
    env.GOOGLE_REDIRECT_URI = wrong; assert.deepEqual((await run('status', ADMIN, { scope: 'admin' })).missing, ['GOOGLE_REDIRECT_URI'], wrong);
  }
  env = { 'Client ID': ENV.GOOGLE_CLIENT_ID, 'Client secret': ENV.GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI: ENV.GOOGLE_REDIRECT_URI };
  assert.equal((await run('status', ADMIN, { scope: 'admin' })).configured, true, 'names first used in Supabase');
  env = { ...ENV, GOOGLE_CLIENT_ID: '182613437691-abc.apps.googleusercontent.com' };
  assert.equal((await run('status', ADMIN, { scope: 'admin' })).project_number, '182613437691');
});

test('step 4 migration: runs twice and its rollback removes only its own functions', async () => {
  const name = '20261218090000_google_locations.sql', db = await openDatabase({ until: name });
  const picture = async () => (await db.query("select p.oid::regprocedure::text n, md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text, '') v from pg_proc p where p.pronamespace = 'public'::regnamespace order by 1")).rows;
  const old = await picture(), sql = await migration(name);
  await db.exec(sql); await db.exec(sql);
  const now = new Map((await picture()).map((r) => [r.n, r.v])); assert.equal(now.size, old.length + 4);
  for (const r of old) assert.equal(now.get(r.n), r.v, r.n);
  await db.exec(await readFile(new URL(`../../supabase/rollback/${name.replace('.sql', '.down.sql')}`, import.meta.url), 'utf8'));
  assert.deepEqual(await picture(), old);
});

test('"Ouvrir l’espace": reviews and statistics stay hidden until the shop agrees, and only the shop itself can agree', async () => {
  google.businesses = { 'acc-a': { 'accounts/1': [place(11, 'Boucherie')] } };
  await connect(A, 'acc-a'); const loc = (await run('locations', A)).locations[0].id;
  await as(pg, 'service_role', 'select public.google_server_save_reviews($1, $2)', [loc, JSON.stringify([{ google_review_id: 'r1', star_rating: 5, review_created_at: '2026-12-01T10:00:00Z' }])]);
  await as(pg, 'service_role', 'select public.google_server_save_reputation($1, 4.5, 10)', [loc]);
  await as(pg, 'service_role', "select public.google_server_save_metrics($1, jsonb_build_array(jsonb_build_object('metric_date', current_date - 1, 'metric', 'CALL_CLICKS', 'value', 3)))", [loc]);
  const own = { ...A, session_id: id(901) }, opened = { ...A, session_id: id(902) };
  const tables = ['client_google_reviews', 'client_google_metrics_daily', 'client_google_reputation_snapshots'];
  const sees = async (who) => Promise.all(tables.map(async (t) => (await as(pg, who, `select count(*)::int n from public.${t}`))[0].n));
  await as(pg, opened, 'select public.mark_admin_view()'); await as(pg, opened, 'select public.mark_admin_view()');
  assert.deepEqual(await sees(own), [1, 1, 1]); assert.deepEqual(await sees(A), [1, 1, 1]); assert.deepEqual(await sees(opened), [0, 0, 0]);
  assert.equal((await as(pg, opened, 'select public.google_reputation_summary() s'))[0].s.average_rating, null);
  await assert.rejects(as(pg, opened, 'select public.save_my_google_sharing(true)'), /admin_view/);
  await as(pg, own, 'select public.save_my_google_sharing(true)'); assert.deepEqual(await sees(opened), [1, 1, 1]);
  await as(pg, own, 'select public.save_my_google_sharing(false)'); assert.deepEqual(await sees(opened), [0, 0, 0]);
  await assert.rejects(as(pg, opened, 'delete from public.client_admin_view_sessions'), /permission denied/);
  await assert.rejects(as(pg, 'anon', 'select public.mark_admin_view()'), /permission denied/);
});

test('step 5 migration: runs twice and its rollback restores the previous rules', async () => {
  const name = '20261219090000_google_admin_view.sql', db = await openDatabase({ until: name });
  const picture = async () => (await db.query(`select p.oid::regprocedure::text n, md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text, '') v from pg_proc p where p.pronamespace = 'public'::regnamespace
    union all select tablename || policyname, qual from pg_policies union all select tablename, 'table' from pg_tables where schemaname = 'public' order by 1, 2`)).rows;
  const old = await picture(), sql = await migration(name);
  await db.exec(sql); await db.exec(sql);
  await db.exec(await readFile(new URL(`../../supabase/rollback/${name.replace('.sql', '.down.sql')}`, import.meta.url), 'utf8'));
  assert.deepEqual(await picture(), old);
});

// ---------- Connected by Stamup, with one Google account that manages several shops ----------
const connectFor = async (who, account = 'agency') => run('callback', ADMIN, google.authorize((await run('start', ADMIN, { client_id: who.sub })).url, account));
const choose = (who, location) => as(pg, ADMIN, 'select public.admin_save_google_location($1, $2)', [who.sub, location]);

test('connected by Stamup: the shop never sees the other businesses nor the account, whatever it asks', async () => {
  google.businesses = { agency: { 'accounts/1': [place(11, 'Boucherie A'), place(12, 'Bar B')] } };
  assert.deepEqual(await connectFor(A), { result: 'connected' }); assert.equal((await row(A)).connected_by_stamup, true); assert.equal((await row(ADMIN)), undefined);
  const all = (await run('locations', ADMIN, { client_id: A.sub })).locations; assert.equal(all.length, 2);
  const [a, b] = ['Boucherie A', 'Bar B'].map((t) => all.find((l) => l.title === t).id);
  const visible = async () => (await as(pg, A, 'select title from public.client_google_locations')).map((r) => r.title);
  const answers = async () => { const out = [await run('status', A), await run('refresh', A)]; await later(); out.push(await run('locations', A)); return out; };
  assert.deepEqual(await visible(), []);
  for (const s of await answers()) { assert.equal(s.status, 'connected'); assert.equal(s.by_stamup, true); assert.doesNotMatch(JSON.stringify(s), /Bar B|Boucherie A|agency/); }
  await assert.rejects(as(pg, A, 'select public.save_my_google_locations($1, $2)', [[b], b]), /managed_by_stamup/);
  await assert.rejects(as(pg, A, 'select public.admin_save_google_location($1, $2)', [A.sub, b]), /Forbidden/);
  await assert.rejects(as(pg, A, 'select public._google_choose_locations($1, $1, $2, $3)', [A.sub, [b], b]), /permission denied/);
  await assert.rejects(as(pg, A, 'select google_account_email from public.client_google_connections'), /permission denied/);
  await choose(A, a);
  assert.deepEqual(await visible(), ['Boucherie A']);
  for (const s of await answers()) { assert.deepEqual(titles(s), ['Boucherie A']); assert.doesNotMatch(JSON.stringify(s), /Bar B|agency/); }
  const state = (await as(pg, ADMIN, 'select * from public.admin_google_locations()')).find((r) => r.client_id === A.sub).state;
  assert.equal(state.by_stamup, true); assert.equal(state.account_email, 'agency@gmail.test'); assert.equal(state.locations.length, 2);
  assert.equal((await pg.query("select actor_id from public.loyalty_audit_logs where event_type = 'google_connected' order by created_at desc limit 1")).rows[0].actor_id, ADMIN.sub);
});

test('connected by Stamup: no automatic choice, and one business is never given to two shops', async () => {
  google.businesses = { agency: { 'accounts/1': [place(11, 'Boucherie A')] } };
  await connectFor(A); await connectFor(B);
  const a = (await run('locations', ADMIN, { client_id: A.sub })).locations[0], b = (await run('locations', ADMIN, { client_id: B.sub })).locations[0];
  assert.equal(a.is_selected, false, 'the only business of the account may belong to another shop');
  await assert.rejects(choose(A, b.id), /location_not_found/);
  await choose(A, a.id); await assert.rejects(choose(B, b.id), /location_already_used/);
  assert.equal((await run('disconnect', ADMIN, { client_id: A.sub })).google_access, 'kept', 'the other shops keep their access');
  assert.equal((await run('refresh', B)).status, 'connected'); await choose(B, b.id);
});

test('connected by Stamup: only the Super Admin who started can finish, and only while the module is on', async () => {
  const start = async () => google.authorize((await run('start', ADMIN, { client_id: A.sub })).url, 'agency');
  let answer = await start();
  for (const who of [A, B]) assert.equal((await run('callback', who, answer)).error, 'invalid_state');
  assert.equal((await run('callback', ADMIN, { state: 'invented', code: 'x' })).error, 'invalid_state');
  assert.equal((await run('callback', ADMIN, answer)).result, 'connected'); await run('disconnect', ADMIN, { client_id: A.sub });
  // A link started by a shop and opened by the Super Admin attaches nothing.
  assert.equal((await run('callback', ADMIN, google.authorize((await run('start', B)).url, 'agency'))).error, 'invalid_state');
  // A shop naming another one only ever starts for itself.
  await run('start', B, { client_id: A.sub });
  assert.equal((await pg.query('select count(*)::int n from public.client_google_oauth_states where client_id = $1', [A.sub])).rows[0].n, 0);
  assert.equal((await run('start', ADMIN, { client_id: OFF.sub })).error, 'feature_not_enabled');
  answer = await start(); await feature(A, false);
  assert.equal((await run('callback', ADMIN, answer)).error, 'feature_not_enabled'); assert.equal(await row(A), undefined);
});

test('a shop can replace Stamup’s connection with its own account, and Stamup cannot take it back while it works', async () => {
  google.businesses = { agency: { 'accounts/1': [place(11, 'Boucherie A'), place(12, 'Bar B')] }, own: { 'accounts/2': [place(11, 'Boucherie A')] } };
  await connectFor(A); await connectFor(B); await run('locations', ADMIN, { client_id: A.sub });
  await connect(A, 'own');
  assert.equal((await row(A)).connected_by_stamup, false); await later();
  const s = await run('locations', A); assert.deepEqual(titles(s), ['Boucherie A']); assert.equal(s.account_email, 'own@gmail.test'); assert.equal(s.locations[0].is_primary, true);
  assert.equal((await run('refresh', B)).status, 'connected', 'the other shop keeps Stamup’s account');
  assert.equal((await run('start', ADMIN, { client_id: A.sub })).error, 'connected_by_shop');
});

test('step 6 migration: runs twice, its rollback restores the previous rules and refuses while Stamup connections exist', async () => {
  const name = '20261220090000_google_admin_connect.sql', db = await openDatabase({ until: name });
  const picture = async () => (await db.query(`select p.oid::regprocedure::text n, md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text, '') v from pg_proc p where p.pronamespace = 'public'::regnamespace
    union all select tablename || policyname, qual from pg_policies union all select table_name || '.' || column_name, data_type from information_schema.columns where table_schema = 'public'
    union all select column_name, grantee from information_schema.column_privileges where table_name = 'client_google_connections' and grantee = 'authenticated' order by 1, 2`)).rows;
  const old = await picture(), sql = await migration(name), down = await readFile(new URL(`../../supabase/rollback/${name.replace('.sql', '.down.sql')}`, import.meta.url), 'utf8');
  await db.exec(sql); await db.exec(sql);
  await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [A.sub, A.email, { business_name: A.email, city: 'Nice' }]);
  await db.query("insert into public.client_google_connections (client_id, google_account_id, connected_by_stamup) values ($1, 'agency', true)", [A.sub]);
  await assert.rejects(db.exec(down), /Disconnect the shops/);
  await db.exec('delete from public.client_google_connections'); await db.exec(down);
  assert.deepEqual(await picture(), old);
});

test('Super Admin chooses the business of a shop connected with its own account, in both places, but never one used by another shop', async () => {
  google.businesses = { own: { 'accounts/1': [place(11, 'Boucherie A'), place(12, 'Bar B')] } };
  await connect(A, 'own'); await connect(B, 'own');
  const ids = async (who) => Object.fromEntries((await run('locations', who)).locations.map((l) => [l.title, l.id])), a = await ids(A), b = await ids(B);
  const main = async (who) => (await pg.query('select title from public.client_google_locations where client_id = $1 and is_primary', [who.sub])).rows[0]?.title;
  const opened = { ...B, session_id: id(903) }, save = (who, x) => as(pg, who, 'select public.save_my_google_locations($1, $2)', [[x], x]);
  await as(pg, opened, 'select public.mark_admin_view()');
  await choose(A, a['Boucherie A']); assert.equal(await main(A), 'Boucherie A');
  await assert.rejects(choose(B, b['Boucherie A']), /location_already_used/); await assert.rejects(save(opened, b['Boucherie A']), /location_already_used/);
  await save(opened, b['Bar B']); assert.equal(await main(B), 'Bar B');
  await assert.rejects(choose(A, b['Bar B']), /location_not_found/); await assert.rejects(as(pg, B, 'select public.admin_save_google_location($1, $2)', [A.sub, a['Bar B']]), /Forbidden/);
  await save(B, b['Boucherie A']); assert.equal(await main(B), 'Boucherie A', 'the shop itself stays free to choose');
});

test('step 7 migration: runs twice and its rollback restores the previous functions', async () => {
  const name = '20261221090000_google_admin_choice.sql', db = await openDatabase({ until: name });
  const picture = async () => (await db.query("select p.oid::regprocedure::text n, md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text, '') v from pg_proc p where p.pronamespace = 'public'::regnamespace order by 1")).rows;
  const old = await picture(), sql = await migration(name);
  await db.exec(sql); await db.exec(sql);
  await db.exec(await readFile(new URL(`../../supabase/rollback/${name.replace('.sql', '.down.sql')}`, import.meta.url), 'utf8'));
  assert.deepEqual(await picture(), old);
});

// ---------- Reviews, rating and statistics ----------
const opinion = (n, starRating = 'FIVE', extra = {}) => ({ reviewId: `r${n}`, reviewer: { displayName: `Client ${n}` }, starRating, comment: `Avis ${n}`, createTime: `2026-12-0${n}T10:00:00Z`, updateTime: `2026-12-0${n}T10:00:00Z`, ...extra });
const day = (ago, value) => { const x = new Date(Date.now() - ago * 864e5); return { date: { year: x.getUTCFullYear(), month: x.getUTCMonth() + 1, day: x.getUTCDate() }, ...(value == null ? {} : { value: String(value) }) }; };
const summary = async (who) => (await as(pg, who, 'select public.google_reputation_summary() s'))[0].s;
const reviewsOf = async (who) => (await as(pg, who, 'select * from public.google_reviews_page()')).map((r) => r.comment);

test('reviews and statistics: every page is read, figures are Google’s own, and days not published yet are not zeros', async () => {
  google.businesses = { 'acc-a': { 'accounts/1': [place(11, 'Boucherie')] } };
  google.reviews = { 'locations/11': [opinion(1, 'FIVE', { reviewReply: { comment: 'Merci', updateTime: '2026-12-02T10:00:00Z' } }), opinion(2, 'FOUR'), opinion(3, 'ONE', { reviewer: { displayName: 'Caché', isAnonymous: true }, comment: undefined })] };
  google.metrics = { 'locations/11': { CALL_CLICKS: [day(6, 3), day(5), day(4, 2), day(2), day(1)], WEBSITE_CLICKS: [day(6), day(4, 1), day(2)], OTHER: [day(6, 9)] } };
  await connect(A, 'acc-a'); const s = await run('locations', A);
  assert.equal(s.reviews.error, null); assert.ok(s.reviews.synced_at && s.metrics.synced_at);
  const x = await summary(A); assert.equal(x.source, 'google'); assert.equal(x.average_rating, 4.5); assert.equal(x.total_reviews, 3); assert.equal(x.unanswered, 2);
  assert.deepEqual(await reviewsOf(A), [null, 'Avis 2', 'Avis 1']); assert.equal((await as(pg, A, 'select * from public.google_reviews_page()'))[0].reviewer_name, null);
  const m = (await as(pg, A, 'select metric, value::int v from public.client_google_metrics_daily order by metric, metric_date'));
  assert.deepEqual(m.map((r) => [r.metric, r.v]), [['CALL_CLICKS', 3], ['CALL_CLICKS', 0], ['CALL_CLICKS', 2], ['WEBSITE_CLICKS', 0], ['WEBSITE_CLICKS', 1]]);
  assert.deepEqual(await reviewsOf(B), []); assert.deepEqual(await as(pg, ADMIN, 'select * from public.client_google_reviews'), [], 'the Super Admin needs the shop’s agreement');
  google.reviews['locations/11'].shift(); await later(); await run('locations', A);
  assert.deepEqual(await reviewsOf(A), [null, 'Avis 2'], 'a review deleted at Google disappears');
  assert.equal((await run('locations', A)).error, 'sync_too_soon');
});

test('reviews and statistics: one service refused does not stop the other, and nothing is invented', async () => {
  google.businesses = { 'acc-a': { 'accounts/1': [place(11, 'Boucherie')] } }; google.reviews = { 'locations/11': [opinion(1)] }; google.metrics = { 'locations/11': { CALL_CLICKS: [day(4, 2)] } };
  google.reviewsError = [403, [{ reason: 'SERVICE_DISABLED' }]];
  await connect(A, 'acc-a'); let s = await run('locations', A);
  assert.equal(s.status, 'connected'); assert.equal(s.reviews.error, 'api_disabled'); assert.equal(s.metrics.error, null);
  const x = await summary(A); assert.equal(x.average_rating, null); assert.equal(x.total_reviews, null); assert.deepEqual(await reviewsOf(A), []);
  google.reviewsError = null; google.metricsError = QUOTA_ZERO; await later(); s = await run('locations', A);
  assert.equal(s.reviews.error, null); assert.equal(s.metrics.error, 'api_approval_pending'); assert.equal((await reviewsOf(A)).length, 1);
  assert.equal((await as(pg, A, 'select count(*)::int n from public.client_google_metrics_daily'))[0].n, 1, 'figures already received stay');
});

test('reviews follow the chosen business: none before the choice, read at once after it, replaced when it changes', async () => {
  google.businesses = { agency: { 'accounts/1': [place(11, 'Boucherie A'), place(12, 'Bar B')] } };
  google.reviews = { 'locations/11': [opinion(1)], 'locations/12': [opinion(2)] };
  await connectFor(A); const list = (await run('locations', ADMIN, { client_id: A.sub })).locations, find = (t) => list.find((l) => l.title === t).id;
  assert.ok(!google.calls.some((c) => c.url.includes('/reviews')));
  await choose(A, find('Boucherie A')); assert.equal((await run('locations', ADMIN, { client_id: A.sub })).reviews.error, null);
  assert.deepEqual(await reviewsOf(A), ['Avis 1']);
  await choose(A, find('Bar B')); assert.deepEqual(await reviewsOf(A), []);
  await run('locations', ADMIN, { client_id: A.sub }); assert.deepEqual(await reviewsOf(A), ['Avis 2']);
});

test('hourly job: reads a newly chosen business, then every shop once a day even when its page is open all day', async () => {
  google.businesses = { 'acc-a': { 'accounts/1': [place(11, 'Boucherie')] } }; google.reviews = { 'locations/11': [opinion(1)] };
  const job = () => run('refresh', null, {}, ENV.GOOGLE_CRON_SECRET);
  await connect(A, 'acc-a'); assert.equal((await job()).checked, 0, 'nothing chosen yet: the page does the first reading');
  await run('locations', A); assert.equal((await job()).checked, 0);
  await pg.exec("update public.client_google_sync_logs set started_at = started_at - interval '25 hours'; update public.client_google_connections set connected_at = connected_at - interval '26 hours', last_checked_at = now()");
  google.reviews['locations/11'].push(opinion(2));
  assert.equal((await job()).checked, 1); assert.deepEqual(await reviewsOf(A), ['Avis 2', 'Avis 1']); assert.equal((await job()).checked, 0);
});

test('step 8 migration: runs twice and its rollback restores the previous functions', async () => {
  const name = '20261222090000_google_data_sync.sql', db = await openDatabase({ until: name });
  const picture = async () => (await db.query("select p.oid::regprocedure::text n, md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text, '') v from pg_proc p where p.pronamespace = 'public'::regnamespace order by 1")).rows;
  const old = await picture(), sql = await migration(name);
  await db.exec(sql); await db.exec(sql);
  await db.exec(await readFile(new URL(`../../supabase/rollback/${name.replace('.sql', '.down.sql')}`, import.meta.url), 'utf8'));
  assert.deepEqual(await picture(), old);
});

test('a shop of the Super Admin’s own account: its opened space shows and shares its data; other shops still decide themselves', async () => {
  google.businesses = { 'acc-x': { 'accounts/1': [place(11, 'Boucherie')] }, 'acc-a': { 'accounts/2': [place(12, 'Bar')] } };
  google.reviews = { 'locations/11': [opinion(1)], 'locations/12': [opinion(2)] };
  await feature(ADMIN, true); await connect(ADMIN, 'acc-x'); await run('locations', ADMIN); await connect(A, 'acc-a'); await run('locations', A);
  const mine = { ...ADMIN, session_id: id(904) }, theirs = { ...A, session_id: id(905) };
  for (const who of [mine, theirs]) await as(pg, who, 'select public.mark_admin_view()');
  assert.deepEqual(await reviewsOf(mine), ['Avis 1']); await as(pg, mine, 'select public.save_my_google_sharing(true)');
  assert.deepEqual(await reviewsOf(theirs), []); await assert.rejects(as(pg, theirs, 'select public.save_my_google_sharing(true)'), /admin_view/);
  await feature(ADMIN, false);
});

test('step 9 migration: runs twice and its rollback restores the previous function', async () => {
  const name = '20261223090000_google_own_shop.sql', db = await openDatabase({ until: name });
  const picture = async () => (await db.query("select p.oid::regprocedure::text n, md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text, '') v from pg_proc p where p.pronamespace = 'public'::regnamespace order by 1")).rows;
  const old = await picture(), sql = await migration(name);
  await db.exec(sql); await db.exec(sql);
  await db.exec(await readFile(new URL(`../../supabase/rollback/${name.replace('.sql', '.down.sql')}`, import.meta.url), 'utf8'));
  assert.deepEqual(await picture(), old);
});

test('statistics chart: 18 months read live, views added together, only known days, nothing saved, same access rules', async () => {
  google.businesses = { 'acc-a': { 'accounts/1': [place(11, 'Boucherie')] } };
  google.metrics = { 'locations/11': { BUSINESS_IMPRESSIONS_MOBILE_MAPS: [day(500), day(400, 5), day(399), day(3, 2), day(1)], BUSINESS_IMPRESSIONS_DESKTOP_SEARCH: [day(400, 1), day(3, 4)], CALL_CLICKS: [day(399, 7)], BUSINESS_DIRECTION_REQUESTS: [day(3, 1)] } };
  await connect(A, 'acc-a'); assert.equal((await run('statistics', A)).error, 'location_required'); await run('locations', A);
  const before = (await pg.query('select count(*)::int n from public.client_google_metrics_daily')).rows[0].n, r = await run('statistics', A);
  const date = (ago) => new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10);
  assert.deepEqual(r.days, [[date(400), 6, 0, 0, 0], [date(399), 0, 7, 0, 0], [date(3), 6, 0, 0, 1]]);
  const start = new URL(google.calls.at(-1).url).searchParams; assert.ok(Date.now() - Date.UTC(start.get('dailyRange.start_date.year'), start.get('dailyRange.start_date.month') - 1, start.get('dailyRange.start_date.day')) > 540 * 864e5);
  assert.equal((await pg.query('select count(*)::int n from public.client_google_metrics_daily')).rows[0].n, before);
  const opened = { ...A, session_id: id(906) }; await as(pg, opened, 'select public.mark_admin_view()');
  assert.equal((await run('statistics', opened)).error, 'not_shared'); await as(pg, A, 'select public.save_my_google_sharing(true)'); assert.equal((await run('statistics', opened)).days.length, 3);
  assert.equal((await run('statistics', STAFF)).error, 'owner_required'); assert.equal((await run('statistics', OFF)).error, 'feature_not_enabled'); assert.equal((await run('statistics', null)).error, 'auth_required');
  assert.equal((await run('statistics', B, { client_id: A.sub })).error, 'location_required', 'never another shop');
});

test('step 10 migration: runs twice and its rollback removes only its own function', async () => {
  const name = '20261224090000_google_statistics.sql', db = await openDatabase({ until: name });
  const picture = async () => (await db.query("select p.oid::regprocedure::text n, md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text, '') v from pg_proc p where p.pronamespace = 'public'::regnamespace order by 1")).rows;
  const old = await picture(), sql = await migration(name);
  await db.exec(sql); await db.exec(sql);
  await db.exec(await readFile(new URL(`../../supabase/rollback/${name.replace('.sql', '.down.sql')}`, import.meta.url), 'utf8'));
  assert.deepEqual(await picture(), old);
});

// ---------- Alerts and automatic replies ----------
const fresh = (n, starRating = 'FIVE', extra = {}) => { const t = new Date(Date.now() + n * 1000).toISOString(); return opinion(n, starRating, { reviewId: `f${n}`, createTime: t, updateTime: t, reviewer: { displayName: 'Marie Dupont' }, ...extra }); };
const hourly = async () => { await pg.exec("update public.client_google_sync_logs set started_at = started_at - interval '1 hour'"); return run('refresh', null, {}, ENV.GOOGLE_CRON_SECRET); };
const settings = (who, auto, min = 5, texts = ['Merci {prénom}, à bientôt chez nous.'], notify = true) => as(pg, who, 'select public.save_my_google_review_settings($1, $2, $3, $4) r', [notify, auto, min, texts]);
const ready = async () => {
  await pg.exec('delete from public.client_google_review_settings; delete from public.client_notifications');
  google.businesses = { 'acc-a': { 'accounts/1': [place(11, 'Boucherie')] } }; google.reviews = { 'locations/11': [opinion(1)] };
  await connect(A, 'acc-a'); await run('locations', A);
};

test('new review: one alert within the hour, never for old reviews, never twice, and the e-mail does not contain the review', async () => {
  await ready(); assert.equal(mails.length, 0, 'the first reading does not alert');
  google.reviews['locations/11'].unshift(fresh(1, 'TWO')); await hourly();
  assert.equal(mails.length, 1); assert.equal(mails[0].to, A.email); assert.doesNotMatch(JSON.stringify(mails), /Marie|Avis 1|étoile/);
  await hourly(); assert.equal(mails.length, 1); assert.equal(google.puts.length, 0, 'automatic replies are off by default');
  const n = await as(pg, A, "select title, route from public.client_notifications"); assert.deepEqual(n, [{ title: 'Nouvel avis Google', route: '#reviews' }]);
  await settings(A, false, 5, [], false); google.reviews['locations/11'].unshift(fresh(2)); await hourly();
  assert.equal(mails.length, 1, 'e-mail switched off'); assert.equal((await as(pg, A, "select count(*)::int n from public.client_notifications"))[0].n, 2);
});

test('automatic reply: only after the shop’s own agreement, only new 4–5 star reviews, once, and never over an existing reply', async () => {
  await ready(); await settings(A, true);
  google.reviews['locations/11'].unshift(fresh(1), fresh(2, 'FOUR'), fresh(3, 'ONE'), fresh(4, 'FIVE', { reviewReply: { comment: 'Déjà répondu' } }), fresh(5, 'FIVE', { reviewer: { isAnonymous: true, displayName: 'X' } })); await pg.exec("update public.client_google_sync_logs set started_at = started_at - interval '2 days'");
  google.reviews['locations/11'].pop(); await hourly();
  // Only the first page (2 reviews in the simulated Google) is read each hour.
  assert.deepEqual(google.puts, [{ place: 'locations/11', id: 'f1', comment: 'Merci Marie, à bientôt chez nous.' }]);
  await later(); await run('locations', A); assert.deepEqual(google.puts.map((p) => [p.id, p.comment]), [['f1', 'Merci Marie, à bientôt chez nous.'], ['f5', 'Merci, à bientôt chez nous.']]);
  assert.match(mails.at(-1).text, /réponse automatique/); await hourly(); assert.equal(google.puts.length, 2);
  assert.equal((await as(pg, A, "select public.google_reputation_summary() s"))[0].s.unanswered, 2);
  google.reviews['locations/11'].unshift(fresh(6)); google.beforeReply = (r) => { r.reviewReply = { comment: 'Le patron a répondu' }; }; await hourly();
  assert.equal(google.puts.length, 2, 'the owner answered on Google meanwhile'); google.beforeReply = null;
  google.reviews['locations/11'].unshift(fresh(7)); google.putError = true; await hourly(); await hourly();
  assert.equal(google.puts.length, 3, 'a failure is not tried again'); assert.match(mails.at(-1).text, /répondez sur Google/);
});

test('automatic reply: stops with the switch, the module, another business or a disconnection; the Super Admin cannot agree for a client', async () => {
  await ready(); const opened = { ...A, session_id: id(907) }; await as(pg, opened, 'select public.mark_admin_view()');
  await assert.rejects(settings(opened, true), /admin_view/); await settings(opened, false); await assert.rejects(settings(A, true, 3), /check/); await assert.rejects(settings(A, true, 5, []), /text_required/); await assert.rejects(settings(A, true, 5, ['court']), /invalid_text/);
  await assert.rejects(as(pg, A, 'update public.client_google_review_settings set auto_min_rating = 4'), /permission denied/); assert.deepEqual(await as(pg, B, 'select * from public.client_google_review_settings'), []);
  const enabled = async () => (await pg.query('select auto_location_id from public.client_google_review_settings where client_id = $1', [A.sub])).rows[0].auto_location_id !== null;
  await settings(A, true); assert.ok(await enabled()); const consent = (await pg.query('select auto_consent_at from public.client_google_review_settings')).rows[0].auto_consent_at;
  await settings(A, true, 4); assert.deepEqual((await pg.query('select auto_consent_at from public.client_google_review_settings')).rows[0].auto_consent_at, consent);
  google.reviews['locations/11'].unshift(fresh(1)); google.beforeReply = () => {}; await settings(A, false); await hourly(); assert.equal(google.puts.length, 0);
  await settings(A, true); await hourly(); assert.equal(google.puts.length, 0, 'reviews already seen stay without automatic reply');
  await run('disconnect', A); assert.equal(await enabled(), false); await connect(A, 'acc-a'); await run('locations', A); google.reviews['locations/11'].unshift(fresh(2)); await hourly(); assert.equal(google.puts.length, 0);
});

test('reviews per month: counted for the main business only, with the same access rules', async () => {
  await ready(); google.reviews['locations/11'].push(opinion(2, 'ONE'), opinion(3, 'FIVE', { createTime: '2025-11-30T23:30:00Z' })); await later(); await run('locations', A);
  const months = (who) => as(pg, who, "select month::text, star_rating s, total::int n from public.google_reviews_by_month()");
  assert.deepEqual(await months(A), [{ month: '2025-12-01', s: 5, n: 1 }, { month: '2026-12-01', s: 1, n: 1 }, { month: '2026-12-01', s: 5, n: 1 }]); assert.deepEqual(await months(B), []);
  const opened = { ...A, session_id: id(908) }; await as(pg, opened, 'select public.mark_admin_view()'); assert.deepEqual(await months(opened), []);
});

test('reply text: first name only when it looks like one', () => {
  const text = (name) => oauth.replyText(['Bonjour {prénom}, merci !'], name, 'x');
  assert.equal(text('Élodie Martin'), 'Bonjour Élodie, merci !'); for (const n of [null, '', '123', 'J.', '<b>']) assert.equal(text(n), 'Bonjour, merci !');
});

test('step 11 migration: runs twice and its rollback restores the previous database', async () => {
  const name = '20261225090000_google_review_replies.sql', db = await openDatabase({ until: name });
  const picture = async () => (await db.query(`select p.oid::regprocedure::text n, md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text, '') v from pg_proc p where p.pronamespace = 'public'::regnamespace
    union all select tablename || policyname, qual from pg_policies union all select table_name || '.' || column_name, data_type from information_schema.columns where table_schema = 'public' order by 1, 2`)).rows;
  const old = await picture(), sql = await migration(name);
  await db.exec(sql); await db.exec(sql);
  await db.exec(await readFile(new URL(`../../supabase/rollback/${name.replace('.sql', '.down.sql')}`, import.meta.url), 'utf8'));
  assert.deepEqual(await picture(), old);
});
