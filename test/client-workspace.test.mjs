import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const file = async (path) => readFile(new URL(path, root), 'utf8');

test('database migration creates all 9 reusable workspace tables with server-side feature RLS', async () => {
  const sql = await file('supabase/migrations/20261212233000_client_workspace.sql');
  const tables = [
    'client_feature_access',
    'content_calendar_items',
    'content_calendar_media',
    'content_calendar_feedback',
    'content_calendar_versions',
    'content_calendar_audit_log',
    'client_notifications',
    'seo_geo_metrics',
    'social_media_metrics',
  ];
  for (const t of tables) {
    assert.match(sql, new RegExp(`create table if not exists public\\.${t}`), `missing table ${t}`);
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`), `missing RLS on ${t}`);
  }
  assert.match(sql, /function public\.client_has_feature/);
  assert.match(sql, /function public\.respond_to_content_calendar/);
  assert.match(sql, /content_calendar_admin_notes/);
  assert.doesNotMatch(sql, /sof\.barakat@gmail\.com/i, 'email must not be hardcoded in SQL');
});

test('client dashboard exposes all 5 modules in order with feature gating and first-login password change', async () => {
  const html = await file('loyalty/dashboard/index.html');
  const js = await file('loyalty/assets/client.js');
  const idxLoyalty = html.indexOf('data-route="card"');
  const idxAnalytics = html.indexOf('data-feature="analytics"');
  const idxSeo = html.indexOf('data-feature="seo_geo"');
  const idxSocial = html.indexOf('data-feature="social_media"');
  const idxCal = html.indexOf('data-feature="content_calendar"');
  assert.ok(idxLoyalty > 0 && idxLoyalty < idxAnalytics && idxAnalytics < idxSeo && idxSeo < idxSocial && idxSocial < idxCal, 'sidebar order');
  for (const token of ['featureEnabled', 'data-an-tab', 'data-an-period', 'data-an-bar', 'ws-detail-panel', 'client_analytics_entries', 'kwList', 'respond_to_content_calendar', 'workspace-notifications', 'checkFirstLoginPassword', 'createSignedUrl']) {
    assert.ok(js.includes(token), `missing ${token} in client.js`);
  }
  assert.doesNotMatch(js, /sof\.barakat@gmail\.com/i, 'email must not be hardcoded in client.js');
});

test('super admin exposes Client features, Content Calendar, and SEO/Social reporting modules', async () => {
  const html = await file('loyalty/admin/index.html');
  const adminJs = await file('loyalty/assets/admin.js');
  const wsJs = await file('loyalty/assets/admin-workspace.js');
  for (const route of ['data-route="features"', 'data-route="content"', 'data-route="reports"']) {
    assert.ok(html.includes(route), `missing ${route} in admin/index.html`);
  }
  assert.ok(adminJs.includes('StamupAdminWorkspace'));
  for (const token of ['client_feature_access', 'client_analytics_entries', 'content_calendar_admin_notes', 'content_calendar_versions', 'content_calendar_audit_log', 'workspace-notifications', 'seo_geo_metrics', 'social_media_metrics']) {
    assert.ok(wsJs.includes(token), `missing ${token} in admin-workspace.js`);
  }
  assert.doesNotMatch(wsJs, /sof\.barakat@gmail\.com/i, 'email must not be hardcoded in admin-workspace.js');
});

test('workspace-notifications Edge Function handles review submission, client decisions, and reminders', async () => {
  const fn = await file('supabase/functions/workspace-notifications/index.ts');
  for (const action of ['submitted_for_review', 'decision_made', 'remind_due', 'reminder_key', 'is_platform_admin']) {
    assert.ok(fn.includes(action), `missing ${action} in workspace-notifications`);
  }
});

test('client_analytics_entries migration enforces analytics feature RLS and tracks visitor details', async () => {
  const sql = await file('supabase/migrations/20261212235000_client_analytics_entries.sql');
  assert.match(sql, /create table if not exists public\.client_analytics_entries/);
  assert.match(sql, /alter table public\.client_analytics_entries enable row level security/);
  assert.match(sql, /client_has_feature\(auth\.uid\(\), 'analytics'\)/);
  assert.match(sql, /visitors\s+integer/);
  assert.doesNotMatch(sql, /sof\.barakat@gmail\.com/i);
});
