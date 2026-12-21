// Admin e-mails and prospecting tables: who may use them, and what is accepted. Nothing is sent, nothing leaves this computer.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { as, migration, openDatabase } from './harness.mjs';
import { attachment, checkEmail, checkPdf, countEmail, readBody, requireAdmin } from '../../supabase/functions/_shared/admin-email.ts';

const FILE = '20261231090000_admin_only_prospecting_and_email_limit.sql', id = (n) => `00000000-0000-4000-8000-0000000000e${n}`;
const SHOP = { sub: id(1), email: 'shop@test.local' }, ADMIN = { sub: id(2), email: 'admin@test.local', app_metadata: { role: 'platform_admin' } };
// A shop writes what it wants in user_metadata: it must never count.
const FAKE = { sub: id(3), email: 'fake@test.local', user_metadata: { role: 'platform_admin' } };
const TABLES = ['cm_contacts', 'cm_events', 'cm_templates'];
let pg; const q = async (sql, a) => (await pg.query(sql, a)).rows;

before(async () => {
  pg = await openDatabase({ until: FILE });
  for (const u of [SHOP, ADMIN, FAKE]) await pg.query('insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values ($1,$2,$3,$4)', [u.sub, u.email, { business_name: u.email, city: 'Nice', ...u.user_metadata }, u.app_metadata ?? {}]);
  // The tables as they were in production, open to every signed-in account.
  await pg.exec(await readFile(new URL('../../supabase/cold_marketing.sql', import.meta.url), 'utf8'));
  for (const t of TABLES) await pg.exec(`drop policy ${t}_admin on public.${t}; create policy ${t}_admin on public.${t} for all to authenticated using (true) with check (true)`);
  await pg.exec("insert into public.cm_contacts (business_name, email, service) values ('Prospect', 'p@test.local', 'site'); insert into public.cm_events (contact_id, event_type) select id, 'email_sent' from public.cm_contacts");
});

test('prospecting: open before, administrators only after, and every row is kept', async () => {
  assert.equal((await as(pg, SHOP, 'select * from public.cm_contacts')).length, 1, 'the problem is reproduced');
  const count = async () => Promise.all(TABLES.map(async (t) => (await q(`select * from public.${t} order by id`))));
  const kept = await count(); assert.ok(kept.every((r) => r.length));
  await pg.exec(await migration(FILE)); await pg.exec(await migration(FILE)); // can run twice
  for (const t of TABLES) {
    await assert.rejects(as(pg, 'anon', `select * from public.${t}`), /permission denied/);
    await assert.rejects(as(pg, 'anon', `delete from public.${t}`), /permission denied/);
    for (const who of [SHOP, FAKE]) {
      assert.equal((await as(pg, who, `select * from public.${t}`)).length, 0);
      assert.equal((await as(pg, who, `update public.${t} set created_at = now() returning id`)).length, 0);
      assert.equal((await as(pg, who, `delete from public.${t} returning id`)).length, 0);
      await assert.rejects(as(pg, who, `truncate public.${t} cascade`), /permission denied/);
    }
    assert.ok((await as(pg, ADMIN, `select * from public.${t}`)).length);
  }
  for (const who of [SHOP, FAKE, 'anon']) {
    await assert.rejects(as(pg, who, "insert into public.cm_contacts (business_name, service) values ('x', 'y')"), /row-level security|permission denied/);
    await assert.rejects(as(pg, who, "insert into public.cm_templates (name, channel, message) values ('x','email','x')"), /row-level security|permission denied/);
    await assert.rejects(as(pg, who, `insert into public.cm_events (contact_id, event_type) values ('${kept[0][0].id}','click')`), /row-level security|permission denied/);
  }
  assert.deepEqual(await count(), kept);
  const [c] = await as(pg, ADMIN, "insert into public.cm_contacts (business_name, service) values ('Neuf', 'site') returning id");
  assert.equal((await as(pg, ADMIN, 'update public.cm_contacts set notes = $2 where id = $1 returning id', [c.id, 'ok'])).length, 1);
  assert.equal((await as(pg, ADMIN, 'delete from public.cm_contacts where id = $1 returning id', [c.id])).length, 1);
  // The links in the e-mails already sent still count their clicks.
  await as(pg, 'anon', 'select public.cm_track_click($1,$2,$3)', [kept[0][0].id, null, 'https://stamup.app/']);
});

test('sending limit: 120 a minute, 1000 a day, kept by the server alone', async () => {
  const quota = async (u = ADMIN) => (await as(pg, 'service_role', 'select public.admin_email_quota($1,$2) r', [u.sub, 'send-devis']))[0].r;
  for (const who of ['anon', SHOP, ADMIN]) {
    await assert.rejects(as(pg, who, 'select public.admin_email_quota($1,$2)', [ADMIN.sub, 'x']), /permission denied/);
    await assert.rejects(as(pg, who, 'select * from public.admin_email_log'), /permission denied/);
  }
  for (let i = 0; i < 120; i++) assert.equal((await quota()).allowed, true);
  assert.deepEqual(await quota(), { allowed: false, retry_after: 60 }); assert.equal((await quota(SHOP)).allowed, true, 'one limit for each account');
  await pg.exec("update public.admin_email_log set sent_at = now() - interval '2 hours'"); assert.equal((await quota()).allowed, true);
  await pg.query("insert into public.admin_email_log (admin_id, function_name, sent_at) select $1, 'x', now() - interval '3 hours' from generate_series(1, 900)", [ADMIN.sub]);
  const r = await quota(); assert.equal(r.allowed, false); assert.ok(r.retry_after > 70000);
});

test('only an administrator passes, checked by the server', async () => {
  const g = (who) => ({ token: who === 'anon' ? '' : 't', userId: async () => who.sub ?? null, isAdmin: async () => (await as(pg, who, 'select public.is_platform_admin() r'))[0].r, quota: async () => ({ allowed: false, retry_after: 61 }) });
  await assert.rejects(requireAdmin(g('anon')), { status: 401 });
  await assert.rejects(requireAdmin({ ...g(SHOP), userId: async () => null }), { status: 401 }, 'the public key is not a session');
  await assert.rejects(requireAdmin(g(SHOP)), { status: 403 }); await assert.rejects(requireAdmin(g(FAKE)), { status: 403 });
  assert.equal(await requireAdmin(g(ADMIN)), ADMIN.sub);
  await assert.rejects(countEmail(g(ADMIN), ADMIN.sub), { status: 429, message: /2 min/ });
  // In both functions the check is the first thing done, before the body is read.
  for (const f of ['send-client-report', 'send-devis']) assert.match(await readFile(new URL(`../../supabase/functions/${f}/index.ts`, import.meta.url), 'utf8'), /try \{\s+const g = guard\(req, "[a-z-]+"\), adminId = await requireAdmin\(g\);\s+const body = await readBody[\s\S]*checkEmail\(body\);[\s\S]*await countEmail\(g, adminId\);[\s\S]*api\.resend\.com/);
});

test('e-mail content: normal e-mails pass, everything else is refused', async () => {
  const ok = { type: 'custom', to: ' marie.dupont+a@boulangerie-du-port.fr ', business_name: 'Boulangerie “Du Port”', subject: 'Offre\r\nBcc: x@y.fr', body: 'Bonjour', cta_url: 'mailto:contact@test.fr?subject=ok', reply_to: undefined, contact_name: null, extras: { links: [{ label: 'a', url: 'https://a.fr' }], bannerUrl: '' } };
  checkEmail(ok); assert.equal(ok.to, 'marie.dupont+a@boulangerie-du-port.fr'); assert.equal(ok.subject, 'Offre Bcc: x@y.fr');
  checkEmail({ type: 'html', preview: true }); checkEmail({ preview: true, type: 'custom', cta_url: 'www.site.fr' });
  const no = (o) => assert.throws(() => checkEmail({ to: 'a@b.fr', business_name: 'x', ...o }), { status: 400 }, JSON.stringify(o).slice(0, 80));
  for (const to of ['a@b.fr,c@d.fr', 'a@b.fr;c@d.fr', 'A <a@b.fr>', 'a@b.fr\nBcc: c@d.fr', 'a@b', 'ab.fr', '', `${'a'.repeat(250)}@b.fr`, ['a@b.fr', 'c@d.fr'], { a: 1 }]) no({ to });
  no({ reply_to: 'a@b.fr, c@d.fr' }); no({ business_name: '' }); no({ subject: 'x'.repeat(301) }); no({ html: 'x'.repeat(1_000_001) }); no({ body: 5 });
  no({ cta_url: 'javascript:alert(1)' }); no({ cta_url: 'java\nscript:alert(1)' }); no({ extras: { links: [{ url: 'data:text/html,x' }] } }); no({ extras: { a: { b: { c: { d: { e: { f: 1 } } } } } } });
  checkPdf(Buffer.from('%PDF-1.7 test').toString('base64')); assert.throws(() => checkPdf(Buffer.from('MZ program').toString('base64')), { status: 400 });
  const post = (b) => new Request('https://x.test', { method: 'POST', body: b });
  assert.deepEqual(await readBody(post('{"a":1}'), 50), { a: 1 }); await assert.rejects(readBody(post('x'.repeat(60)), 50), { status: 413 });
  for (const b of ['', '[]', 'nope', 'null']) await assert.rejects(readBody(post(b), 50), { status: 400 });
});

test('attachments: public https files only, also after a redirect', async () => {
  const seen = [], get = async (u) => { seen.push(String(u)); return u.pathname === '/r' ? new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/' } }) : u.pathname === '/404' ? new Response('', { status: 404 }) : new Response('%PDF'); };
  assert.deepEqual(await attachment({ filename: 'a/b.pdf', url: 'https://files.test.fr/x.pdf' }, get), { filename: 'a-b.pdf', content: 'JVBERg==' });
  for (const url of ['http://files.test.fr/x', 'https://127.0.0.1/', 'https://localhost/', 'https://[::1]/', 'https://u:p@test.fr/', 'https://test.fr:8443/', 'https://db.internal/', 'file:///etc/passwd', 'nope', 'https://test.fr/r', 'https://test.fr/404']) await assert.rejects(attachment({ filename: 'x', url }, get), { status: 400 }, url);
  assert.ok(!seen.some((u) => u.startsWith('http:')));
});

test('calendar reminders: a visitor is refused before anything is read or sent', async () => {
  const code = await readFile(new URL('../../supabase/functions/workspace-notifications/index.ts', import.meta.url), 'utf8'), part = code.slice(code.indexOf('action === "remind_due"'));
  assert.match(part, /^[^\n]*\n[^\n]*getUser\(\);\s+if \(!user\) return json\([^\n]*401\);\s+const \{ data: isAdmin \}[^\n]*\s+if \(isAdmin !== true\) return json\([^\n]*403\);/);
});
