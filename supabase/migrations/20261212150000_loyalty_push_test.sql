-- Customers can send themselves a test notification from their card (one every 30 seconds).
alter table public.loyalty_push_subscriptions add column if not exists last_test_at timestamptz;
