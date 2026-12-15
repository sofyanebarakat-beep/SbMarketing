// Supabase side of the Stamup loyalty app (Edge Functions and migrations stay in this repo).
// The app's screens are tested in the Stamup repo (test/loyalty-app.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const file = async (path) => readFile(new URL(path, root), 'utf8');

test('loyalty-admin Edge Function uses the service role and Resend', async () => {
  const fn = await file('supabase/functions/loyalty-admin/index.ts');
  assert.match(fn, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(fn, /RESEND_API_KEY/);
});

test('card design requests are protected by row level security', async () => {
  const migration = await file('supabase/migrations/20261206233000_loyalty_card_design_requests.sql');
  assert.match(migration, /enable row level security/);
  assert.match(migration, /protect_loyalty_design_admin_fields/);
});

test('fraud protection and visit-triggered Google reviews exist in the database', async () => {
  const migration = await file('supabase/migrations/20261208143000_loyalty_fraud_and_reviews.sql');
  assert.match(migration, /review_after_visits/);
  assert.match(migration, /_classify_loyalty_fraud_event/);
});

test('main admin links to the Stamup super admin', async () => {
  assert.match(await file('admin/index.html'), /https:\/\/stamup\.app\/loyalty\/admin\//);
});

test('only manually created clients can request feature activation', async () => {
  const [fn, migration] = await Promise.all([
    file('supabase/functions/workspace-notifications/index.ts'),
    file('supabase/migrations/20261221100000_client_feature_activation_requests.sql'),
  ]);
  assert.match(fn, /feature_activation_requested/);
  assert.match(fn, /app_metadata\?\.created_by_admin/);
  assert.match(fn, /ADMIN_NOTIFICATION_EMAIL/);
  assert.match(migration, /client_feature_activation_requests/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /client_id = auth\.uid\(\)/);
});
