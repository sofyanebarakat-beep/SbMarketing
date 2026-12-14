import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const file = async (path) => readFile(new URL(path, root), 'utf8');
// Database and Edge Function checks. The dashboard and admin screens are in the Stamup repo (test/loyalty-app.test.mjs).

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

test('client_credits migration enforces credits feature RLS and atomic credit deduction RPC', async () => {
  const sql = await file('supabase/migrations/20261213001000_client_credits_and_website_analytics.sql');
  assert.match(sql, /add column if not exists credits boolean/);
  assert.match(sql, /create table if not exists public\.client_credit_balances/);
  assert.match(sql, /create table if not exists public\.client_credit_requests/);
  assert.match(sql, /client_has_feature\(auth\.uid\(\), 'credits'\)/);
  assert.match(sql, /function public\.admin_update_credit_request/);
  assert.match(sql, /function public\.client_reply_credit_request/);
  assert.doesNotMatch(sql, /sof\.barakat@gmail\.com/i);
});

test('reviews, ads, and team migration + client-team Edge Function are wired with RLS', async () => {
  const sql = await file('supabase/migrations/20261213010000_reviews_ads_team.sql');
  for (const t of ['client_google_reviews_metrics', 'client_ads_entries', 'client_staff_members']) {
    assert.match(sql, new RegExp(`create table if not exists public\\.${t}`), `missing ${t}`);
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`), `missing RLS on ${t}`);
  }
  assert.match(sql, /function public\.effective_establishment_id/);
  assert.match(sql, /function public\.is_active_staff_of/);
  assert.doesNotMatch(sql, /sof\.barakat@gmail\.com/i);

  const fn = await file('supabase/functions/client-team/index.ts');
  for (const token of ['team_feature_not_enabled', 'client_staff_members', 'must_change_password']) {
    assert.ok(fn.includes(token), `missing ${token} in client-team`);
  }
});

test('support_chat migration enforces RLS', async () => {
  const sql = await file('supabase/migrations/20261213035000_client_support_chat.sql');
  assert.match(sql, /add column if not exists support_chat boolean/);
  assert.match(sql, /create table if not exists public\.client_support_messages/);
  assert.match(sql, /alter table public\.client_support_messages enable row level security/);
  assert.match(sql, /function public\.send_support_message/);
  assert.match(sql, /function public\.mark_support_messages_read/);
  assert.doesNotMatch(sql, /sof\.barakat@gmail\.com/i);
});
