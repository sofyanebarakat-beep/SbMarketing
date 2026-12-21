// A shop deletes its own account. The real rules run on the in-memory database; files, Google and e-mails are simulated.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from './harness.mjs';
import { BUCKETS, deleteAccount } from '../../supabase/functions/_shared/delete-account.ts';

const id = (n) => `00000000-0000-4000-8000-0000000000d${n}`;
const [A, B, DEMO] = [1, 2, 3].map((n) => ({ id: id(n), email: `d${n}@test.local`, app_metadata: n === 3 ? { google_play_review: true } : {} }));
let pg, storage, mails;
const q = async (sql, args) => (await pg.query(sql, args)).rows;
const run = (user, o = {}, body = { confirm: 'SUPPRIMER', password: 'right' }) => deleteAccount({
  user, body, isAdmin: async () => false, checkPassword: async (_, p) => (p === 'right' ? 'ok' : 'wrong'),
  ownsShop: async (x) => (await q('select 1 from public.butcher_profiles where id = $1', [x])).length > 0,
  ownsOtherBusiness: async (x) => (await q('select 1 from public.localy_listings where owner_id = $1', [x])).length > 0,
  disconnectGoogle: async () => {},
  list: async (bucket, folder, offset) => {
    const names = new Map();
    for (const p of storage[bucket] ?? []) if (p.startsWith(`${folder}/`)) { const [first, ...rest] = p.slice(folder.length + 1).split('/'); names.set(first, rest.length ? null : 'file'); }
    return [...names].map(([name, i]) => ({ name, id: i })).slice(offset, offset + 100);
  },
  remove: async (bucket, paths) => { storage[bucket] = storage[bucket].filter((p) => !paths.includes(p)); },
  deleteUser: async (x) => { await pg.query('delete from auth.users where id = $1', [x]); },
  confirm: async (to) => { mails.push(to); }, log: () => {}, ...o,
});
// Number of rows of each public table that still name this shop.
const traces = async (shop) => {
  const found = [];
  for (const { t, c } of await q("select table_name t, column_name c from information_schema.columns join information_schema.tables using (table_schema, table_name) where table_schema = 'public' and table_type = 'BASE TABLE' and data_type = 'uuid' and column_name in ('id','butcher_id','client_id','establishment_id','owner_client_id','target_establishment_id','owner_id')"))
    if ((await q(`select 1 from public."${t}" where "${c}" = $1`, [shop])).length) found.push(`${t}.${c}`);
  return found;
};

before(async () => {
  pg = await openDatabase(); mails = []; storage = Object.fromEntries(BUCKETS.map((b) => [b, []]));
  for (const u of [A, B, DEMO]) {
    await pg.query('insert into auth.users (id, email, raw_user_meta_data) values ($1,$2,$3)', [u.id, u.email, { business_name: u.email, city: 'Nice' }]);
    if (!(await q('select 1 from public.loyalty_programs where establishment_id = $1', [u.id])).length) await pg.query("insert into public.loyalty_programs (establishment_id, name) values ($1, 'Carte')", [u.id]);
    if (!(await q('select 1 from public.loyalty_program_versions v join public.loyalty_programs p on p.id = v.program_id where establishment_id = $1', [u.id])).length)
      await pg.query("insert into public.loyalty_program_versions (program_id, version_number, points_required, reward_type, reward_description) select id, 1, 10, 'free_product', 'Un café offert' from public.loyalty_programs where establishment_id = $1", [u.id]);
    await pg.query("update public.loyalty_programs set status = 'active', validation_mode = 'automatic', location_required = false where establishment_id = $1", [u.id]);
    const [{ t }] = await q('select public_token t from public.loyalty_programs where establishment_id = $1', [u.id]);
    await q('select public.public_enroll_loyalty($1,$2,$3,p_email_marketing => true)', [t, 'Marie', `c-${u.email}`]);
    const [m] = await q('select id from public.loyalty_memberships where establishment_id = $1', [u.id]);
    const [v] = await q('select v.id from public.loyalty_program_versions v join public.loyalty_programs p on p.id = v.program_id where p.establishment_id = $1 limit 1', [u.id]);
    await pg.query("insert into public.loyalty_rewards (membership_id, program_version_id, reward_snapshot) values ($1,$2,'{}')", [m.id, v.id]);
    await pg.query("insert into public.client_staff_members (owner_client_id, staff_user_id, email, full_name, role) values ($1, gen_random_uuid(), $2, 'Équipe', 'cashier')", [u.id, `s-${u.email}`]);
    storage['butcher-media'].push(`${u.id}/logo/a.png`); storage['client-uploads'].push(`${u.id}/2026-12/x/b.jpg`);
    for (let i = 0; i < 230; i++) storage['client-content'].push(`${u.id}/calendar/${i}.png`);
  }
});

test('refused without the session, the word, the password, or for an account that must stay', async () => {
  const no = (code, ...args) => assert.rejects(run(...args), { code });
  await no('unauthorized', null);
  await no('confirmation_required', A, {}, { password: 'right' });
  await no('wrong_password', A, {}, { confirm: 'SUPPRIMER' });
  await no('wrong_password', A, {}, { confirm: 'SUPPRIMER', password: 'bad' });
  await no('too_many_attempts', A, { checkPassword: async () => 'busy' });
  await no('admin_account', A, { isAdmin: async () => true });
  await no('owner_required', { ...A, id: id(9) });
  await no('shared_account', A, { ownsOtherBusiness: async () => true });
  assert.equal((await q('select 1 from auth.users')).length, 3); assert.equal(storage['client-content'].length, 690); assert.deepEqual(mails, []);
});

test('the Google Play demo account answers without deleting anything', async () => {
  assert.deepEqual(await run(DEMO), { result: 'demo_protected' });
  assert.ok((await traces(DEMO.id)).includes('loyalty_memberships.establishment_id')); assert.deepEqual(mails, []);
});

test('an error while deleting files keeps the account, so the shop can try again', async () => {
  await assert.rejects(run(A, { remove: async () => { throw new Error('storage'); } }), /storage/);
  assert.equal((await q('select 1 from auth.users where id = $1', [A.id])).length, 1);
});

test('deletes the shop, its customers and its files, even when Google does not answer, and nothing of the others', async () => {
  const other = await traces(B.id), customers = 'select 1 from public.loyalty_memberships where email = $1';
  assert.ok((await traces(A.id)).length >= 5);
  // A request naming another shop still only deletes the caller.
  assert.deepEqual(await run(A, { disconnectGoogle: async () => { throw new Error('down'); } }, { confirm: 'SUPPRIMER', password: 'right', id: B.id, client_id: B.id }), { result: 'deleted' });
  assert.deepEqual(await traces(A.id), []); assert.equal((await q(customers, [`c-${A.email}`])).length, 0);
  assert.ok(Object.values(storage).flat().every((p) => !p.startsWith(A.id)));
  assert.deepEqual(await traces(B.id), other); assert.equal((await q(customers, [`c-${B.email}`])).length, 1);
  assert.equal(storage['client-content'].length, 460); assert.deepEqual(mails, [A.email]);
});
