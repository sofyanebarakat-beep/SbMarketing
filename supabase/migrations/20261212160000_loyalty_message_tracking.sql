-- Message tracking, per customer: sent to the phone, shown on the phone, opened (notification tapped), read in the card.
alter table public.loyalty_push_messages
  add column if not exists push_sent_at timestamptz,
  add column if not exists push_shown_at timestamptz,
  add column if not exists opened_at timestamptz,
  add column if not exists read_at timestamptz;

-- After sending: the customers whose phone accepted the notification.
create or replace function public._loyalty_push_done(p_id uuid, p_targets integer, p_delivered integer, p_failed integer, p_ok uuid[], p_gone uuid[], p_error text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.loyalty_push_campaigns set status = case when p_error is null then 'sent' else 'failed' end,
    push_targets = p_targets, delivered = p_delivered, failed = p_failed, error = left(p_error, 300), sent_at = now() where id = p_id;
  update public.loyalty_push_messages set push_sent_at = now()
    where campaign_id = p_id and push_sent_at is null
      and membership_id in (select membership_id from public.loyalty_push_subscriptions where id = any(coalesce(p_ok, '{}')));
  update public.loyalty_push_subscriptions set last_success_at = now(), failures = 0 where id = any(coalesce(p_ok, '{}'));
  delete from public.loyalty_push_subscriptions where id = any(coalesce(p_gone, '{}'));
end $$;

-- Reported by the phone itself (service worker): 'shown' when the notification appears, 'opened' when it is tapped.
-- The phone is recognised by its push address, which only it and the server know.
create or replace function public.public_loyalty_push_track(p_endpoint text, p_campaign uuid, p_event text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_member uuid;
begin
  if p_event not in ('shown','opened') then return jsonb_build_object('error','invalid_event'); end if;
  select membership_id into v_member from public.loyalty_push_subscriptions where endpoint = p_endpoint;
  if v_member is null then return jsonb_build_object('error','unknown'); end if;
  update public.loyalty_push_messages set
    push_shown_at = coalesce(push_shown_at, now()),
    opened_at = case when p_event = 'opened' then coalesce(opened_at, now()) else opened_at end,
    read_at = case when p_event = 'opened' then coalesce(read_at, now()) else read_at end
  where campaign_id = p_campaign and membership_id = v_member;
  return jsonb_build_object('ok', found);
end $$;
grant execute on function public.public_loyalty_push_track(text, uuid, text) to anon, authenticated;

-- The customer opened "Messages" on the card: everything listed there is read.
create or replace function public.public_loyalty_inbox_read(p_public_token text, p_member_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  update public.loyalty_push_messages pm set read_at = now()
  from public.loyalty_programs p join public.loyalty_memberships m on m.establishment_id = p.establishment_id and m.member_token = p_member_token
  where p.public_token = p_public_token and pm.membership_id = m.id and pm.read_at is null;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'read', v_n);
end $$;
grant execute on function public.public_loyalty_inbox_read(text, text) to anon, authenticated;

-- The shop's tracking: totals per message, and the detail customer by customer.
create or replace function public.merchant_push_tracking(p_campaign uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_shop uuid := auth.uid();
begin
  if v_shop is null or not exists (select 1 from public.butcher_profiles where id = v_shop) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_campaign is null then
    return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'body', c.body, 'audience', c.audience, 'sent_at', coalesce(c.sent_at, c.send_at), 'status', c.status,
        'recipients', s.total, 'push_sent', s.push_sent, 'shown', s.shown, 'opened', s.opened, 'read', s.read) order by c.created_at desc)
      from (select * from public.loyalty_push_campaigns where establishment_id = v_shop and status = 'sent' order by created_at desc limit 30) c
      cross join lateral (select count(*) total, count(push_sent_at) push_sent, count(push_shown_at) shown, count(opened_at) opened, count(read_at) "read"
        from public.loyalty_push_messages where campaign_id = c.id) s), '[]'::jsonb);
  end if;
  if not exists (select 1 from public.loyalty_push_campaigns where id = p_campaign and establishment_id = v_shop) then return jsonb_build_object('error', 'not_found'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object('name', trim(coalesce(m.first_name, '') || ' ' || coalesce(m.last_name, '')), 'email', m.email, 'phone', m.phone,
      'push_sent_at', pm.push_sent_at, 'shown_at', pm.push_shown_at, 'opened_at', pm.opened_at, 'read_at', pm.read_at)
      order by (pm.opened_at is null), (pm.read_at is null), (pm.push_shown_at is null), m.first_name)
    from public.loyalty_push_messages pm join public.loyalty_memberships m on m.id = pm.membership_id
    where pm.campaign_id = p_campaign), '[]'::jsonb);
end $$;
revoke execute on function public.merchant_push_tracking(uuid) from anon, public;
grant execute on function public.merchant_push_tracking(uuid) to authenticated;

-- Past sends: customers whose phone was subscribed when the message left.
update public.loyalty_push_messages pm set push_sent_at = c.sent_at
from public.loyalty_push_campaigns c
where c.id = pm.campaign_id and c.delivered > 0 and pm.push_sent_at is null
  and exists (select 1 from public.loyalty_push_subscriptions s where s.membership_id = pm.membership_id and s.created_at <= c.sent_at);
