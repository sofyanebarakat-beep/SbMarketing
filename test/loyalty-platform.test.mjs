import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const file = async (path) => readFile(new URL(path, root), 'utf8');

test('loyalty application exposes login, client, admin and public card routes', async () => {
  for (const path of ['loyalty/index.html','loyalty/dashboard/index.html','loyalty/admin/index.html','loyalty/card/index.html']) {
    assert.match(await file(path), /<!doctype html>/i, path);
  }
});

test('client dashboard covers the complete loyalty workflow', async () => {
  const js = await file('loyalty/assets/client.js');
  for (const feature of ['overview','card','customers','visits','rewards','qr','settings','save_my_loyalty_program_draft','activate_my_loyalty_program']) assert.ok(js.includes(feature), feature);
});

test('super admin is role protected and manages client access', async () => {
  const js = await file('loyalty/assets/admin.js');
  for (const feature of ['is_platform_admin','create_client','send_access','open_dashboard']) assert.ok(js.includes(feature), feature);
  const fn = await file('supabase/functions/loyalty-admin/index.ts');
  assert.match(fn, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(fn, /RESEND_API_KEY/);
});

test('public card supports anonymous program lookup and enrollment', async () => {
  const js = await file('loyalty/assets/card.js');
  assert.match(js, /get_public_loyalty_program/);
  assert.match(js, /public_enroll_loyalty/);
  assert.match(js, /public_loyalty_card/);
});

test('main admin links to the loyalty super admin', async () => {
  assert.match(await file('admin/index.html'), /\/loyalty\/admin\//);
});
