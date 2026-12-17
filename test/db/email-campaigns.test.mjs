// E-mail marketing of a shop. Runs on a local database held in memory, sends nothing.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { as, openDatabase, migration } from './harness.mjs';
import { campaignEmail, sendBatches } from '../../supabase/functions/_shared/email-campaign.ts';

const SHOP = { sub: '00000000-0000-4000-8000-0000000000c1', role: 'authenticated', email: 'shop@test.local' }, OTHER = { ...SHOP, sub: '00000000-0000-4000-8000-0000000000c2', email: 'other@test.local' };
let pg, tok, n = 0;
const q = async (sql, args) => (await pg.query(sql, args)).rows;
const enroll = async (agrees) => { n++; return (await as(pg, 'anon', 'select public.public_enroll_loyalty($1,$2,$3,p_email_marketing => $4) r', [tok, 'Marie', `e${n}@test.local`, agrees]))[0].r.member_token; };
const create = async (o = {}, who = SHOP) => (await as(pg, who, 'select public.merchant_email_create($1,$2,$3,$4) r', [o.subject ?? `Offre ${++n}`, o.badge ?? '', o.body ?? 'Bonjour', o.audience ?? 'all']))[0].r;
const info = async (who = SHOP) => (await as(pg, who, 'select public.merchant_email_info() r'))[0].r;
const run = async (answer, campaign = null) => {
  const calls = [];
  const r = await sendBatches({ key: 'k', links: 'https://x.test/l', rpc: async (name, a) => (await as(pg, 'service_role', `select public.${name}(${Object.keys(a).map((k, i) => `${k} => $${i + 1}`).join(',')}) r`, Object.values(a)))[0].r,
    fetch: async (u, o) => { calls.push({ key: o.headers['Idempotency-Key'], mails: JSON.parse(o.body) }); return answer(); } }, campaign);
  return { ...r, calls };
};
const ok = () => new Response('{}', { status: 200 });
const clear = () => pg.query('delete from public.loyalty_email_campaigns');

before(async () => {
  pg = await openDatabase();
  for (const u of [SHOP, OTHER]) await pg.query('insert into auth.users (id, email, raw_user_meta_data) values ($1,$2,$3)', [u.sub, u.email, { business_name: u.email, city: 'Nice' }]);
  if (!(await q('select 1 from public.loyalty_programs where establishment_id = $1', [SHOP.sub])).length) await pg.query("insert into public.loyalty_programs (establishment_id, name) values ($1, 'Carte')", [SHOP.sub]);
  await pg.query("update public.loyalty_programs set status = 'active', validation_mode = 'automatic', location_required = false, max_cards_per_phone = 20 where establishment_id = $1", [SHOP.sub]);
  if (!(await q('select 1 from public.loyalty_program_versions v join public.loyalty_programs p on p.id = v.program_id where establishment_id = $1', [SHOP.sub])).length)
    await pg.query("insert into public.loyalty_program_versions (program_id, version_number, points_required, reward_type, reward_description) select id, 1, 10, 'free_product', 'Un café offert' from public.loyalty_programs where establishment_id = $1", [SHOP.sub]);
  tok = (await q('select public_token t from public.loyalty_programs where establishment_id = $1', [SHOP.sub]))[0].t;
});

test('campaign: only customers who agreed, and the shop alone', async () => {
  await enroll(false); assert.equal((await create()).error, 'empty_audience'); await enroll(true); await enroll(true);
  assert.equal((await info()).audiences.all, 2); assert.equal((await create({}, OTHER)).error, 'program_not_active');
  await assert.rejects(create({}, 'anon'), /permission denied/); await assert.rejects(as(pg, SHOP, 'select * from public.loyalty_email_sends'), /permission denied/); await assert.rejects(as(pg, SHOP, 'select public.loyalty_email_batch_claim()'), /permission denied/);
  assert.equal((await create({ subject: 'x' })).error, 'invalid_subject'); assert.equal((await create({ audience: 'winback' })).error, 'invalid_audience');
  const c = await create({ subject: 'Offre\r\nBcc: a@b.c' }); assert.equal(c.recipients, 2);
  const r = await run(ok, c.id); assert.equal(r.sent, 2); assert.equal(r.calls.length, 1); assert.deepEqual(r.calls[0].mails.map((m) => m.to.length), [1, 1]); assert.equal(r.calls[0].mails[0].subject, 'Offre Bcc: a@b.c');
  assert.equal((await run(ok)).sent, 0, 'never twice'); assert.equal((await info()).used, 2); await clear();
});

test('unsubscribe link works, and an agreement withdrawn before the sending is respected', async () => {
  const c = await create(), [a] = await q('select id from public.loyalty_email_sends where campaign_id = $1', [c.id]);
  assert.equal((await as(pg, 'service_role', 'select public.loyalty_email_stop($1) r', [a.id]))[0].r, true); assert.equal((await info()).audiences.all, 1);
  const last = await enroll(true); await clear(); const d = await create(); assert.equal(d.recipients, 2);
  await as(pg, 'anon', 'select public.public_loyalty_email_consent($1,$2,false)', [tok, last]); assert.equal((await run(ok, d.id)).sent, 1); await clear();
});

test('trouble at the e-mail service: same key again later, final refusal not repeated', async () => {
  const c = await create(), first = await run(() => new Response('{}', { status: 429 }), c.id); assert.equal(first.waiting, 1); assert.equal((await run(ok)).sent, 0, 'not at once');
  await pg.query("update public.loyalty_email_sends set claimed_at = now() - interval '5 minutes'"); const second = await run(ok); assert.equal(second.sent, 1); assert.equal(second.calls[0].key, first.calls[0].key);
  const d = await create(); assert.equal((await run(() => new Response('{}', { status: 422 }), d.id)).failed, 1); await pg.query("update public.loyalty_email_sends set claimed_at = now() - interval '1 hour'"); assert.equal((await run(ok)).sent, 0); await clear();
});

test('limits: 3 campaigns a day, the same one not twice, 100 e-mails a month on the free pack only', async () => {
  const same = { subject: 'Pareil', body: 'Texte' }; await create(same); assert.equal((await create(same)).error, 'already_sent'); await create(); await create(); assert.equal((await create()).error, 'daily_limit'); await clear();
  const [old] = await q("insert into public.loyalty_email_campaigns (establishment_id, subject, badge, body, audience, created_at) values ($1, 'Avant', 'X', 'Texte', 'all', now()) returning id", [SHOP.sub]);
  const [m] = await q('select * from public.loyalty_memberships where establishment_id = $1 limit 1', [SHOP.sub]);
  for (let i = 0; i < 100; i++) { const [x] = await q("insert into public.loyalty_memberships (establishment_id, customer_id, first_name, email, status) values ($1, null, 'X', $2, 'active') returning id", [SHOP.sub, `z${i}@test.local`]).catch(() => q('select $1::uuid id', [m.id])); await pg.query("insert into public.loyalty_email_sends (campaign_id, membership_id, batch, status) values ($1, $2, 0, 'sent') on conflict do nothing", [old.id, x.id]); }
  assert.equal((await info()).used, 100); const r = await create(); assert.equal(r.error, 'monthly_limit'); assert.equal(r.left, 0);
  await pg.query("insert into public.client_feature_access (client_id, pack) values ($1, 'bloom') on conflict (client_id) do update set pack = 'bloom'", [SHOP.sub]); assert.equal((await info()).limit, null); assert.ok((await create()).id); await clear();
});

test('the e-mail: everything escaped, personal card and unsubscribe links', () => {
  const m = campaignEmail({ campaign: 'c', batch: 0, subject: '<script>', badge: '<i>', body: 'A <b>\n\nB', shop: 'Léa\r\n<x>', logo: 'javascript:x', public_token: 't', required: 10, reward: '<u>', to: [] }, { id: 'send-1', email: 'a@b.c', member_token: 'mt', points: 3 }, 'https://x.test/l');
  assert.doesNotMatch(m.html, /<script>|<i>|<b>|<u>|<x>|javascript:/); assert.match(m.html, /loyalty\/stop\/\?e=send-1/); assert.match(m.html, /m=mt/); assert.match(m.html, /3 \/ 10 tampons/); assert.doesNotMatch(m.from, /[\r\n]/); assert.match(m.headers['List-Unsubscribe'], /e=send-1&a=stop/);
});

test('migration: runs twice and its rollback restores the previous functions', async () => {
  const name = '20261230090000_loyalty_email_campaigns.sql', db = await openDatabase({ until: name });
  const picture = async () => (await db.query("select p.oid::regprocedure::text n, regexp_replace(p.prosrc, '\\s+', '', 'g') || coalesce(p.proacl::text, '') v from pg_proc p where p.pronamespace = 'public'::regnamespace union all select table_name || '.' || column_name, coalesce(column_default, '') from information_schema.columns where table_schema = 'public' order by 1, 2")).rows;
  const old = await picture(), sql = await migration(name); await db.exec(sql); await db.exec(sql);
  await db.exec(await readFile(new URL(`../../supabase/rollback/${name.replace('.sql', '.down.sql')}`, import.meta.url), 'utf8')); assert.deepEqual(await picture(), old);
});
