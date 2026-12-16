// Packs Stamp, Bloom and Grow: who can change them, and what each one opens. Run: npm run test:db
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { as, migration, openDatabase } from './harness.mjs';

const FILE = '20261229090000_client_packs.sql', id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const A = { sub: id(1), email: 'a@test.local' }, B = { sub: id(2), email: 'b@test.local' }, STAFF = { sub: id(4), email: 's@test.local' };
const ADMIN = { sub: id(5), email: 'admin@test.local', app_metadata: { role: 'platform_admin' } };
const BLOOM = ['analytics', 'google_reviews', 'support_chat', 'team'], GROW = ['ads', 'content_calendar', 'seo_geo', 'social_media'];
let pg;
const access = async (who) => (await pg.query('select * from public.client_feature_access where client_id = $1', [who.sub])).rows[0];
const on = async (who) => { const f = await access(who); return [...BLOOM, ...GROW].filter((k) => f[k]).sort(); };
const ask = async (who, pack) => (await as(pg, who, 'select public.client_request_pack($1) r', [pack]))[0].r;
const give = (who, pack, by = ADMIN) => as(pg, by, 'select * from public.admin_set_client_pack($1, $2)', [who.sub, pack]);
const requests = async (who) => (await pg.query('select title, status, credits_cost from public.client_credit_requests where client_id = $1 order by created_at', [who.sub])).rows;

before(async () => {
  pg = await openDatabase({ until: FILE });
  for (const u of [A, B, STAFF, ADMIN]) await pg.query('insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values ($1, $2, $3, $4)', [u.sub, u.email, { business_name: u.email, city: 'Nice' }, u.app_metadata ?? {}]);
  await pg.query("insert into public.client_feature_access (client_id, loyalty, analytics) values ($1, false, true) on conflict (client_id) do update set loyalty = false, analytics = true", [B.sub]);
  await pg.query("insert into public.client_staff_members (owner_client_id, staff_user_id, email, full_name, role) values ($1, $2, $3, 'Équipe', 'manager')", [A.sub, STAFF.sub, STAFF.email]);
  const sql = await migration(FILE); await pg.exec(sql); await pg.exec(sql);
});

test('installing changes no access: current shops are on Stamp with the modules they had', async () => {
  const b = await access(B);
  assert.equal(b.pack, 'stamp'); assert.equal(b.loyalty, false); assert.deepEqual(await on(B), ['analytics']);
});

test('a request is free, unique, follows the last choice, and opens nothing', async () => {
  assert.equal((await ask(A, 'bloom')).already_requested, false); assert.equal((await ask(A, 'bloom')).already_requested, true);
  await ask(A, 'grow');
  assert.deepEqual(await requests(A), [{ title: 'Passer au pack Grow', status: 'pending', credits_cost: 0 }]);
  assert.equal((await ask(A, 'stamp')).already_active, true);
  assert.equal((await access(A))?.pack ?? 'stamp', 'stamp');
  await assert.rejects(ask(A, 'gold'), /invalid_pack/); await assert.rejects(ask(STAFF, 'grow'), /owner_required/); await assert.rejects(ask('anon', 'grow'), /permission denied/);
});

test('only the Super Admin changes a pack', async () => {
  await assert.rejects(give(A, 'grow', A), /Forbidden/); await assert.rejects(give(A, 'grow', 'anon'), /permission denied/);
  await as(pg, A, "update public.client_feature_access set pack = 'grow', ads = true").catch(() => {});
  await assert.rejects(as(pg, A, "insert into public.client_feature_access (client_id, pack) values ($1, 'grow') on conflict (client_id) do update set pack = 'grow'", [A.sub]), /row-level security/);
  assert.equal((await access(A))?.pack ?? 'stamp', 'stamp');
});

test('each pack opens exactly its modules, closes the request and tells the shop once', async () => {
  await give(A, 'bloom');
  assert.deepEqual(await on(A), BLOOM); assert.equal((await requests(A))[0].status, 'cancelled', 'Grow was asked, Bloom was given');
  await ask(A, 'grow'); await give(A, 'grow'); await give(A, 'grow');
  assert.deepEqual(await on(A), [...BLOOM, ...GROW].sort()); assert.equal((await requests(A)).at(-1).status, 'completed');
  const notes = await as(pg, A, "select title, route from public.client_notifications where kind = 'pack' order by created_at");
  assert.deepEqual(notes.map((n) => n.title), ['Votre pack est maintenant Bloom', 'Votre pack est maintenant Grow']); assert.equal(notes[0].route, '#pack');
  await give(A, 'stamp'); assert.deepEqual(await on(A), []);
  const a = await access(A); assert.equal(a.loyalty, true); assert.equal(a.credits !== false, true); assert.ok(a.pack_since);
  await give(B, 'bloom'); assert.equal((await access(B)).loyalty, false, 'the loyalty switch is left alone');
  await assert.rejects(give({ sub: id(99) }, 'bloom'), /client_not_found/); await assert.rejects(give(A, 'gold'), /invalid_pack/);
});

test('the switches still add one module to a pack, and the rollback keeps every access', async () => {
  await as(pg, ADMIN, 'update public.client_feature_access set ads = true where client_id = $1', [A.sub]);
  assert.equal((await access(A)).pack, 'stamp'); assert.deepEqual(await on(A), ['ads']);
  await pg.exec(await readFile(new URL(`../../supabase/rollback/${FILE.replace('.sql', '.down.sql')}`, import.meta.url), 'utf8'));
  assert.deepEqual(await on(A), ['ads']); assert.equal('pack' in (await access(A)), false);
});
