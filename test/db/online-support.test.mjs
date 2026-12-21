// Online support: who can write, who reads what, and who manages the resources. Runs on a local database.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { as, openDatabase } from './harness.mjs';

const user = (n, email, extra = {}) => ({ sub: `00000000-0000-4000-8000-0000000000${n}`, role: 'authenticated', email, ...extra });
const SHOP = user('c1', 'shop@test.local'), OTHER = user('c2', 'other@test.local'), NOBODY = user('c4', 'staff@test.local');
const ADMIN = user('c3', 'admin@test.local', { app_metadata: { role: 'platform_admin' } });
let pg;
const send = (who, body, client = null) => as(pg, who, 'select * from public.send_support_message($1,$2)', [body, client]).then((r) => r[0]);
const read = (who) => as(pg, who, 'select * from public.client_support_messages order by created_at');

before(async () => {
  pg = await openDatabase();
  for (const u of [SHOP, OTHER, ADMIN]) await pg.query('insert into auth.users (id, email, raw_user_meta_data) values ($1,$2,$3)', [u.sub, u.email, { business_name: u.email, city: 'Nice' }]);
  await pg.query('update public.client_feature_access set support_chat = false');
});

test('a shop without the Messagerie module writes to Stamup, reads the reply, and never sees another shop', async () => {
  const m = await send(SHOP, '  Bonjour  ', OTHER.sub);
  assert.deepEqual([m.client_id, m.sender_role, m.body, m.read_by_admin], [SHOP.sub, 'client', 'Bonjour', false], 'always its own conversation');
  await send(ADMIN, 'Bonjour, on regarde.', SHOP.sub);
  assert.deepEqual((await read(SHOP)).map((x) => x.sender_role), ['client', 'admin']); assert.deepEqual(await read(OTHER), []);
  const [n] = await as(pg, SHOP, "select route, title from public.client_notifications where kind = 'support_chat'"); assert.equal(n.route, '#chat');
  await as(pg, OTHER, 'select public.mark_support_messages_read($1)', [SHOP.sub]); assert.equal((await read(SHOP))[1].read_by_client, false);
  await as(pg, SHOP, 'select public.mark_support_messages_read()'); assert.equal((await read(SHOP))[1].read_by_client, true); assert.equal((await read(SHOP))[0].read_by_admin, false);
});

test('refused: visitors, staff without a shop, empty text, direct writes and floods', async () => {
  await assert.rejects(send('anon', 'x'), /permission denied/); await assert.rejects(send(NOBODY, 'x'), /shop_required/); await assert.rejects(send(SHOP, '  '), /invalid_message/); await assert.rejects(send(SHOP, 'x'.repeat(4001)), /invalid_message/);
  await assert.rejects(as(pg, SHOP, "insert into public.client_support_messages (client_id, sender_role, body) values ($1,'admin','faux')", [SHOP.sub]), /row-level security/);
  assert.deepEqual(await as(pg, SHOP, "update public.client_support_messages set body = 'faux' returning id"), []);
  for (let i = 0; i < 30; i++) await send(OTHER, `m${i}`); await assert.rejects(send(OTHER, 'trop'), /too_many_messages/); assert.ok(await send(ADMIN, 'réponse', OTHER.sub));
});

test('resources: only the super admin writes them, shops read the published ones, links must be web addresses', async () => {
  const add = (who, o) => as(pg, who, 'insert into public.support_resources (title, body, url, published) values ($1,$2,$3,$4) returning id', [o.title ?? 'Guide', o.body ?? null, o.url ?? null, o.published ?? true]);
  await add(ADMIN, { url: 'https://stamup.app/aide/' }); await add(ADMIN, { title: 'Brouillon', body: 'texte', published: false });
  await assert.rejects(add(ADMIN, { url: 'javascript:alert(1)' }), /check constraint/); await assert.rejects(add(ADMIN, {}), /support_resources_content/); await assert.rejects(add(SHOP, { body: 'x' }), /row-level security/);
  assert.deepEqual((await as(pg, SHOP, 'select title from public.support_resources')).map((x) => x.title), ['Guide']); assert.equal((await as(pg, ADMIN, 'select 1 from public.support_resources')).length, 2);
  assert.deepEqual(await as(pg, SHOP, 'delete from public.support_resources returning id'), []); await assert.rejects(as(pg, 'anon', 'select 1 from public.support_resources'), /permission denied/);
});
