// Magic Avis, second part: phone message, card switches, messages to the shop, goal, results and public rating.
// Runs on a local database held in memory, sends nothing.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { as, openDatabase, migration } from './harness.mjs';
import { messageAlert, reviewPush } from '../../supabase/functions/_shared/loyalty-email.ts';

const SHOP = { sub: '00000000-0000-4000-8000-0000000000b1', role: 'authenticated', email: 'shop@test.local' }, OTHER = { ...SHOP, sub: '00000000-0000-4000-8000-0000000000b2', email: 'other@test.local' };
const LINK = 'https://search.google.com/local/writereview?placeid=abc';
let pg, n = 0, tok;
const q = async (sql, args) => (await pg.query(sql, args)).rows;
const save = (who, o = {}) => {
  const x = { on: true, email: true, push: false, goal: null, rating: null, ...o };
  return as(pg, who, 'select public.save_my_magic_reviews($1,$2,$3,$4,$5,$6,$7,$8,$9) r', [x.on, LINK, 1, x.email, 1, null, x.push, x.goal, x.rating]);
};
const enroll = async (agrees) => { n++; return (await as(pg, 'anon', 'select public.public_enroll_loyalty($1,$2,$3,p_email_marketing => $4) r', [tok, 'Marie', `c${n}@test.local`, agrees]))[0].r; };
const planned = () => q("select e.* from public.loyalty_email_events e join public.loyalty_memberships m on m.id = e.membership_id where m.email = $1 and event_type = 'google_review'", [`c${n}@test.local`]);
const card = async (f, args) => (await as(pg, 'anon', `select public.${f}(${args.map((_, i) => `$${i + 1}`).join(',')}) r`, args))[0].r;
const report = async (who) => (await as(pg, who, 'select public.my_magic_report() r'))[0].r;

before(async () => {
  pg = await openDatabase();
  for (const u of [SHOP, OTHER]) await pg.query('insert into auth.users (id, email, raw_user_meta_data) values ($1,$2,$3)', [u.sub, u.email, { business_name: u.email, city: 'Nice' }]);
  if (!(await q('select 1 from public.loyalty_programs where establishment_id = $1', [SHOP.sub])).length) await pg.query("insert into public.loyalty_programs (establishment_id, name) values ($1, 'Carte')", [SHOP.sub]);
  await pg.query("update public.loyalty_programs set status = 'active', validation_mode = 'automatic', location_required = false, max_cards_per_phone = 20 where establishment_id = $1", [SHOP.sub]);
  if (!(await q('select 1 from public.loyalty_program_versions v join public.loyalty_programs p on p.id = v.program_id where establishment_id = $1', [SHOP.sub])).length)
    await pg.query("insert into public.loyalty_program_versions (program_id, version_number, points_required, reward_type, reward_description) select id, 1, 10, 'free_product', 'Un café offert' from public.loyalty_programs where establishment_id = $1", [SHOP.sub]);
  tok = (await q('select public_token t from public.loyalty_programs where establishment_id = $1', [SHOP.sub]))[0].t;
});

test('phone message: planned without e-mail agreement, and an old page without the new settings still saves', async () => {
  await save(SHOP, { push: true, email: false }); await enroll(false); assert.equal((await planned()).length, 1);
  await as(pg, SHOP, 'select public.save_my_magic_reviews($1,$2,$3,$4,$5,$6)', [true, LINK, 1, true, 1, null]);
  assert.equal((await q('select review_push_enabled p from public.loyalty_automation_settings where establishment_id = $1', [SHOP.sub]))[0].p, true); assert.equal((await planned()).length, 1);
  await save(SHOP, { push: false, email: false }); assert.equal((await planned()).length, 0); await save(SHOP);
  await enroll(false); assert.equal((await planned()).length, 0, 'e-mail only: the agreement is still needed');
  const push = reviewPush({ shop: 'Léa', publicToken: 'abc', event: 'e1', icons: 'https://x.test/i' });
  assert.equal(push.url, 'https://stamup.app/loyalty/card/?token=abc&view=1&open=review'); assert.ok(push.body.length < 120);
});

test('card: e-mail switch without a late welcome e-mail, reward just used, nothing for a wrong card', async () => {
  const m = await enroll(false), id = (await q('select id from public.loyalty_memberships where member_token = $1', [m.member_token]))[0].id, extras = () => card('public_loyalty_extras', [tok, m.member_token]);
  await pg.query("update public.loyalty_memberships set enrolled_at = now() - interval '3 days' where id = $1", [id]);
  assert.equal((await extras()).email_ok, false); await card('public_loyalty_email_consent', [tok, m.member_token, true]);
  assert.equal((await extras()).email_ok, true); assert.equal((await extras()).reward_used_at, null);
  assert.equal((await q("select 1 from public.loyalty_email_events where membership_id = $1 and event_type = 'welcome'", [id])).length, 0);
  await card('public_loyalty_email_consent', [tok, m.member_token, false]); assert.equal((await extras()).email_ok, false);
  const [r] = await q("insert into public.loyalty_rewards (membership_id, program_version_id, reward_snapshot) select $1, v.id, '{}' from public.loyalty_program_versions v join public.loyalty_programs p on p.id = v.program_id where p.establishment_id = $2 limit 1 returning id", [id, SHOP.sub]);
  await as(pg, SHOP, 'select public.merchant_redeem_reward($1)', [r.id]); assert.ok((await extras()).reward_used_at);
  assert.deepEqual(await card('public_loyalty_extras', [tok, 'wrong-token']), {}); assert.equal((await card('public_loyalty_email_consent', [tok, 'wrong-token', true])).error, 'card_not_found');
});

test('message to the shop: 3 a day, read only by this shop, announced once, part of the customer’s data', async () => {
  const m = await enroll(false), write = (text) => card('public_loyalty_write', [tok, m.member_token, text]), read = (who) => as(pg, who, 'select body from public.loyalty_customer_messages');
  assert.equal((await write('x')).error, 'invalid_message'); for (let i = 0; i < 3; i++) assert.equal((await write(`Bonjour ${i}`)).ok, true); assert.equal((await write('Encore')).error, 'daily_limit');
  assert.equal((await read(SHOP)).length, 3); assert.deepEqual(await read(OTHER), []); await assert.rejects(read('anon'), /permission denied/);
  await assert.rejects(as(pg, SHOP, "update public.loyalty_customer_messages set body = 'faux'"), /permission denied/); await as(pg, SHOP, 'update public.loyalty_customer_messages set read_at = now() where read_at is null');
  const alerts = () => as(pg, 'service_role', 'select * from public.loyalty_message_alerts()'), [a] = await alerts(); assert.equal(a.email, SHOP.email); assert.equal(Number(a.total), 3); assert.deepEqual(await alerts(), []);
  await assert.rejects(as(pg, SHOP, 'select * from public.loyalty_message_alerts()'), /permission denied/);
  assert.doesNotMatch(messageAlert('A <i>', 3).html, /<i>/); assert.match(messageAlert('A', 2).html, /depuis leur carte/); assert.match(messageAlert('A', 1).html, /depuis sa carte/);
  assert.equal((await card('public_loyalty_export', [tok, m.member_token])).messages.length, 3);
  await card('public_loyalty_delete', [tok, m.member_token]); assert.equal((await read(SHOP)).length, 0);
});

test('Google figures: rating public only if the shop asked, goal announced once, results per month', async () => {
  await pg.query('insert into public.client_feature_access (client_id, google_reviews) values ($1, true) on conflict (client_id) do update set google_reviews = true', [SHOP.sub]);
  const [c] = await q("insert into public.client_google_connections (client_id, google_account_id, status) values ($1, 'g1', 'connected') returning id", [SHOP.sub]);
  const [l] = await q("insert into public.client_google_locations (client_id, connection_id, google_account_name, google_location_name, title, is_selected, is_primary) values ($1, $2, 'accounts/1', 'locations/1', 'X', true, true) returning id", [SHOP.sub, c.id]);
  await pg.query('insert into public.client_google_reputation_snapshots (client_id, location_id, snapshot_date, average_rating, total_reviews, fetched_at) values ($1, $2, current_date, 4.6, 2, now())', [SHOP.sub, l.id]);
  for (const r of ['a', 'b']) await pg.query('insert into public.client_google_reviews (client_id, location_id, google_review_id, star_rating, review_created_at, review_updated_at, fetched_at) values ($1, $2, $3, 5, now(), now(), now())', [SHOP.sub, l.id, r]);
  const rating = async () => (await card('public_loyalty_extras', [tok, null])).rating;
  await save(SHOP); assert.equal(await rating(), undefined, 'private by default');
  await save(SHOP, { rating: true, goal: 2 }); assert.deepEqual(await rating(), { average: 4.6, total: 2 });
  const notify = () => as(pg, 'service_role', "select public.google_server_notify_reviews($1, 'Nouvel avis', 'x')", [SHOP.sub]), goals = () => q("select body from public.client_notifications where kind = 'google_goal'");
  await notify(); await notify(); assert.equal((await goals()).length, 1); assert.match((await goals())[0].body, /2 avis/);
  await save(SHOP, { goal: 5 }); await notify(); assert.equal((await goals()).length, 1); await assert.rejects(save(SHOP, { goal: 900 }), /invalid_goal/);
  const m = await enroll(false); await card('public_loyalty_review_opened', [tok, m.member_token]).catch(() => {});
  const r = await report(SHOP); assert.equal(r.months.length, 12); assert.equal(r.months[11].reviews, 2); assert.ok(r.months[11].visits > 0); assert.equal(r.opened, 1); assert.ok(r.asked >= 1); assert.equal(r.google, true);
  const other = await report(OTHER); assert.equal(other.google, false); assert.equal(other.asked, 0); await assert.rejects(report('anon'), /permission denied/);
  const opened = { ...SHOP, session_id: '00000000-0000-4000-8000-000000000901' }; await as(pg, opened, 'select public.mark_admin_view()'); assert.equal((await report(opened)).google, false, 'hidden from Stamup');
  await save(opened, { rating: false }); assert.ok(await rating(), 'only the shop changes it');
});

test('migration: runs twice and its rollback restores the previous functions', async () => {
  const name = '20261227090000_magic_reviews_more.sql', db = await openDatabase({ until: name });
  const picture = async () => (await db.query("select p.oid::regprocedure::text n, regexp_replace(p.prosrc, '\\s+', '', 'g') || coalesce(p.proacl::text, '') v from pg_proc p where p.pronamespace = 'public'::regnamespace union all select table_name || '.' || column_name, coalesce(column_default, '') from information_schema.columns where table_schema = 'public' order by 1, 2")).rows;
  const old = await picture(), sql = await migration(name); await db.exec(sql); await db.exec(sql);
  await db.exec(await readFile(new URL(`../../supabase/rollback/${name.replace('.sql', '.down.sql')}`, import.meta.url), 'utf8')); assert.deepEqual(await picture(), old);
});
