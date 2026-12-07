-- The phone fingerprints of the "new cards per phone" limit only serve on the day they are created.
-- Deleted every night, so none is kept more than 48 hours (as stated in the privacy policy).
create or replace function public._loyalty_forget_phones()
returns void language sql security definer set search_path = public as $$
  delete from public.loyalty_signup_phones where created_at < now() - interval '1 day';
  update public.loyalty_audit_logs set entity_reference = null
    where event_type = 'card_limit_reached' and entity_reference is not null and created_at < now() - interval '1 day';
$$;
revoke all on function public._loyalty_forget_phones() from public, anon, authenticated;
select cron.schedule('loyalty-forget-phones', '30 2 * * *', 'select public._loyalty_forget_phones()');
