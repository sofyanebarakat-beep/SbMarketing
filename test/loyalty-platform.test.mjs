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
  for (const feature of ['overview','card','customers','visits','rewards','qr','settings','save_my_loyalty_program_draft','data-offer']) assert.ok(js.includes(feature), feature);
});

test('super admin is role protected and manages client access', async () => {
  const js = await file('loyalty/assets/admin.js');
  for (const feature of ['is_platform_admin','create_client','send_access','open_dashboard']) assert.ok(js.includes(feature), feature);
  const fn = await file('supabase/functions/loyalty-admin/index.ts');
  assert.match(fn, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(fn, /RESEND_API_KEY/);
});

test('card design briefs connect merchants with the super admin', async () => {
  const client = await file('loyalty/assets/client.js');
  const admin = await file('loyalty/assets/admin.js');
  const migration = await file('supabase/migrations/20261206233000_loyalty_card_design_requests.sql');
  for (const feature of ['loyalty_card_design_requests', 'loyalty-card-assets', 'saveDesignRequest']) assert.ok(client.includes(feature), feature);
  for (const feature of ['Designs des cartes', 'createSignedUrl', 'data-design-status']) assert.ok(admin.includes(feature), feature);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /protect_loyalty_design_admin_fields/);
});

test('public card supports anonymous program lookup and enrollment', async () => {
  const js = await file('loyalty/assets/card.js');
  assert.match(js, /get_public_loyalty_program/);
  assert.match(js, /public_enroll_loyalty/);
  assert.match(js, /public_loyalty_card/);
});

test('loyalty app exposes fraud protection and visit-triggered Google reviews', async () => {
  const dashboard = await file('loyalty/assets/client.js');
  const card = await file('loyalty/assets/card.js');
  const migration = await file('supabase/migrations/20261208143000_loyalty_fraud_and_reviews.sql');
  for (const feature of ['save_my_loyalty_features', 'rapid_scan_blocked', 'Avis Google', 'Protection anti-fraude']) assert.ok(dashboard.includes(feature), feature);
  assert.match(card, /google_review_url/);
  assert.match(migration, /review_after_visits/);
  assert.match(migration, /_classify_loyalty_fraud_event/);
});

test('main admin links to the loyalty super admin', async () => {
  assert.match(await file('admin/index.html'), /\/loyalty\/admin\//);
});
