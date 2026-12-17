drop function if exists public.merchant_email_info(), public.merchant_email_create(text, text, text, text), public.loyalty_email_batch_claim(uuid), public.loyalty_email_batch_done(uuid, integer, text, text);
drop function if exists public._loyalty_email_audience(uuid, text), public._loyalty_email_agreed(uuid), public._loyalty_email_used(uuid), public._loyalty_email_limit(uuid);
create or replace function public.loyalty_email_stop(p_event uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_member uuid;
begin
  select membership_id into v_member from public.loyalty_email_events where id = p_event;
  if v_member is null then return false; end if;
  update public.loyalty_consents set consent_status = false, recorded_at = now() where membership_id = v_member and consent_type = 'email_marketing' and consent_status;
  update public.loyalty_email_events set status = 'cancelled' where membership_id = v_member and status in ('pending', 'failed');
  return true;
end $$;
drop table if exists public.loyalty_email_sends, public.loyalty_email_campaigns;
