// Magic Avis: who gets the review e-mail, when, and how it stops. Runs on a local database, sends nothing.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { as, openDatabase, migration } from './harness.mjs';
import { loyaltyEmail } from '../../supabase/functions/_shared/loyalty-email.ts';

const SHOP = { sub: '00000000-0000-4000-8000-0000000000a1', role: 'authenticated', email: 'shop@test.local' }, OTHER = { ...SHOP, sub: '00000000-0000-4000-8000-0000000000a2', email: 'other@test.local' };
const ADMIN = { sub: '00000000-0000-4000-8000-0000000000a3', role: 'authenticated', email: 'admin@test.local', app_metadata: { role: 'platform_admin' } }, URL_OK = 'https://search.google.com/local/writereview?placeid=abc';
let pg, n = 0;
const q = async (sql, args) => (await pg.query(sql, args)).rows;
const save = (who, o = {}) => { const x = { on: true, url: URL_OK, visits: 1, email: true, days: 1, text: null, ...o }; return as(pg, who, 'select public.save_my_magic_reviews($1,$2,$3,$4,$5,$6) r', [x.on, x.url, x.visits, x.email, x.days, x.text]); };
const token = async () => (await q('select public_token t from public.loyalty_programs where establishment_id = $1', [SHOP.sub]))[0].t;
const enroll = async (agrees) => { n++; return (await as(pg, 'anon', 'select public.public_enroll_loyalty($1,$2,$3,p_email_marketing => $4) r', [await token(), 'Marie', `c${n}@test.local`, agrees]))[0].r; };
const emailOnly = () => q('update public.loyalty_automation_settings set review_push_enabled = false where establishment_id = $1', [SHOP.sub]); // these tests are about the e-mail
const planned = () => q("select e.* from public.loyalty_email_events e join public.loyalty_memberships m on m.id = e.membership_id where m.email = $1 and event_type = 'google_review'", [`c${n}@test.local`]);

before(async () => {
  pg = await openDatabase();
  for (const u of [SHOP, OTHER, ADMIN]) await pg.query('insert into auth.users (id, email, raw_user_meta_data) values ($1,$2,$3)', [u.sub, u.email, { business_name: u.email, city: 'Nice' }]);
  if (!(await q('select 1 from public.loyalty_programs where establishment_id = $1', [SHOP.sub])).length) await pg.query("insert into public.loyalty_programs (establishment_id, name) values ($1, 'Carte')", [SHOP.sub]);
  await pg.query("update public.loyalty_programs set status = 'active', validation_mode = 'automatic', location_required = false, max_cards_per_phone = 20 where establishment_id = $1", [SHOP.sub]).catch((e) => { throw new Error('program: ' + e.message); });
  if (!(await q('select 1 from public.loyalty_program_versions v join public.loyalty_programs p on p.id = v.program_id where establishment_id = $1', [SHOP.sub])).length)
    await pg.query("insert into public.loyalty_program_versions (program_id, version_number, points_required, reward_type, reward_description) select id, 1, 10, 'free_product', 'Un café offert' from public.loyalty_programs where establishment_id = $1", [SHOP.sub]);
});

test('settings: checked, and a Google link is required to switch it on', async () => {
  await assert.rejects(save(SHOP, { url: '' }), /review_url_required/); await assert.rejects(save(SHOP, { url: 'https://google.com.evil.example/x' }), /invalid_google_review_url/);
  await assert.rejects(save(SHOP, { days: 0 }), /invalid_delay/); await assert.rejects(save(SHOP, { visits: 0 }), /invalid_review_threshold/); await assert.rejects(save(SHOP, { text: 'court' }), /invalid_message/);
  await assert.rejects(save('anon'), /permission denied/);
});

test('one e-mail the day after the scan, only for a customer who agreed, once per card', async () => {
  await save(SHOP); await emailOnly(); await enroll(false); assert.equal((await planned()).length, 0, 'no agreement, no e-mail');
  const card = await enroll(true), [e] = await planned(); assert.ok(e, 'planned after the first scan');
  const hours = (new Date(e.send_after) - Date.now()) / 36e5; assert.ok(hours > 23.9 && hours < 24.1, String(hours)); assert.equal(card.google_review_url, URL_OK);
  await pg.query('update public.loyalty_memberships set points_balance = points_balance + 1 where id = $1', [e.membership_id]); assert.equal((await planned()).length, 1);
});

test('no e-mail when the customer already opened Google from the card, or when the shop switches it off', async () => {
  const card = await enroll(true); await as(pg, 'anon', 'select public.public_loyalty_review_opened($1,$2)', [await token(), card.member_token]);
  assert.equal((await planned())[0].status, 'cancelled');
  await enroll(true); await save(SHOP, { email: false }); assert.equal((await planned()).length, 0);
  assert.ok((await enroll(true)).google_review_url, 'the page on the card stays'); assert.equal((await planned()).length, 0);
  await save(SHOP, { on: false }); assert.equal((await enroll(true)).google_review_url, null); await save(SHOP);
});

test('links of the e-mail: click counted, unsubscribe removes the agreement, and only the server can use them', async () => {
  await enroll(true); const [e] = await planned(), server = (f, id) => as(pg, 'service_role', `select public.${f}($1) r`, [id]).then((x) => x[0].r);
  for (const who of ['anon', SHOP]) for (const f of ['loyalty_email_click', 'loyalty_email_stop']) await assert.rejects(as(pg, who, `select public.${f}($1)`, [e.id]), /permission denied/);
  assert.equal(await server('loyalty_email_click', e.id), URL_OK); assert.ok((await planned())[0].clicked_at); assert.equal(await server('loyalty_email_click', SHOP.sub), null);
  assert.equal(await server('loyalty_email_stop', e.id), true); assert.equal(await server('loyalty_email_stop', SHOP.sub), false); assert.equal((await planned())[0].status, 'cancelled');
  assert.equal((await q("select consent_status s from public.loyalty_consents where membership_id = $1 and consent_type = 'email_marketing'", [e.membership_id]))[0].s, false);
  assert.deepEqual(await as(pg, OTHER, 'select id from public.loyalty_email_events'), []);
});

test('the e-mail: shows the stamps, the shop’s name and text, escapes everything, and can be stopped', () => {
  const x = { event: SHOP.sub, type: 'google_review', shop: 'Chez <b>Léa</b>\r\nBcc: x', firstName: 'Marie', points: 3, required: 10, reward: 'Un café <i>', publicToken: 'abc', memberToken: 'm1', message: 'Merci {prénom} <script>', links: 'https://x.test/link' }, m = loyaltyEmail(x);
  assert.match(m.html, /3 \/ 10 tampons/); assert.match(m.html, /Encore 7 pour recevoir/); assert.match(m.html, /Merci Marie &lt;script&gt;/); assert.match(m.html, /Donner mon avis sur Google/);
  assert.match(m.html, /loyalty\/stop\/\?e=/); assert.match(m.headers['List-Unsubscribe'], /a=stop>$/); assert.doesNotMatch(m.html, /<script>|<i>|Artisans Bouchers/); assert.doesNotMatch(m.from + m.subject, /[\r\n]/);
  assert.match(loyaltyEmail({ ...x, points: 10, firstName: null }).html, /Votre récompense vous attend/); assert.equal(loyaltyEmail({ ...x, type: 'other' }), null);
  for (const type of ['welcome', 'near_reward', 'reward_unlocked']) assert.match(loyaltyEmail({ ...x, type }).html, /Ne plus recevoir/);
});

test('Super Admin chat message reaches the shop’s notifications again', async () => {
  const cols = await q("select 1 from information_schema.columns where table_name = 'client_notifications' and column_name = 'kind'"); assert.equal(cols.length, 1);
  if (!(await as(pg, ADMIN, 'select public.is_platform_admin() r'))[0].r) return assert.fail('the test admin is not an admin');
  await as(pg, ADMIN, 'select public.send_support_message($1,$2)', ['Bonjour', SHOP.sub]);
  assert.deepEqual(await as(pg, SHOP, 'select kind, route from public.client_notifications'), [{ kind: 'support_chat', route: '#chat' }]);
});

test('migration: runs twice and its rollback restores the previous functions', async () => {
  const name = '20261226090000_magic_reviews.sql', db = await openDatabase({ until: name });
  const picture = async () => (await db.query("select p.oid::regprocedure::text n, regexp_replace(p.prosrc, '\\s+', '', 'g') v from pg_proc p where p.pronamespace = 'public'::regnamespace union all select table_name || '.' || column_name, coalesce(column_default, '') from information_schema.columns where table_schema = 'public' and column_name <> 'kind' order by 1, 2")).rows;
  const old = await picture(), sql = await migration(name); await db.exec(sql); await db.exec(sql);
  await db.exec(await readFile(new URL(`../../supabase/rollback/${name.replace('.sql', '.down.sql')}`, import.meta.url), 'utf8')); assert.deepEqual(await picture(), old);
});
