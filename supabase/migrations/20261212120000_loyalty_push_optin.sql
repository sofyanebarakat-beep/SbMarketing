-- Push notification opt-in: optional "+1 stamp" when a customer turns notifications on (once per card).
alter table public.loyalty_programs add column if not exists push_bonus boolean not null default false;
alter table public.loyalty_memberships add column if not exists push_bonus_at timestamptz;

alter table public.loyalty_point_transactions drop constraint if exists loyalty_point_transactions_transaction_type_check;
alter table public.loyalty_point_transactions add constraint loyalty_point_transactions_transaction_type_check
  check (transaction_type = any (array['visit','reward_unlock','manual_adjustment','reconciliation','welcome_bonus','referral','push_bonus']));

-- What the card shows before asking: is there a bonus, and has this card already received it?
create or replace function public.public_loyalty_push_info(p_public_token text, p_member_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_bonus boolean; v_at timestamptz; v_found boolean := false;
begin
  select p.push_bonus, m.push_bonus_at, m.id is not null into v_bonus, v_at, v_found
  from public.loyalty_programs p
  left join public.loyalty_memberships m on m.establishment_id = p.establishment_id and m.member_token = p_member_token
  where p.public_token = p_public_token and p.status in ('active','suspended');
  if not coalesce(v_found, false) then return jsonb_build_object('error', 'card_not_found'); end if;
  return jsonb_build_object('bonus', coalesce(v_bonus, false) and v_at is null, 'claimed', v_at is not null);
end $$;
grant execute on function public.public_loyalty_push_info(text, text) to anon, authenticated;

create or replace function public.public_loyalty_push_subscribe(p_public_token text, p_member_token text, p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_m public.loyalty_memberships; v_bonus boolean; v_res jsonb;
begin
  select m.* into v_m from public.loyalty_programs p
  join public.loyalty_memberships m on m.establishment_id = p.establishment_id and m.member_token = p_member_token
  where p.public_token = p_public_token and p.status in ('active','suspended');
  if v_m.id is null then return jsonb_build_object('error', 'card_not_found'); end if;
  if coalesce(p_endpoint, '') !~ '^https://' or char_length(p_endpoint) > 1000 or char_length(coalesce(p_p256dh, '')) not between 20 and 200 or char_length(coalesce(p_auth, '')) not between 8 and 100 then
    return jsonb_build_object('error', 'invalid_subscription'); end if;
  if (select count(*) from public.loyalty_push_subscriptions where membership_id = v_m.id) >= 5 then
    delete from public.loyalty_push_subscriptions where id = (select id from public.loyalty_push_subscriptions where membership_id = v_m.id order by created_at limit 1);
  end if;
  insert into public.loyalty_push_subscriptions (membership_id, establishment_id, endpoint, p256dh, auth, user_agent)
  values (v_m.id, v_m.establishment_id, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update set membership_id = excluded.membership_id, establishment_id = excluded.establishment_id,
    p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent, failures = 0;
  -- The thank-you stamp, once per card, when the shop offers it.
  select push_bonus into v_bonus from public.loyalty_programs where establishment_id = v_m.establishment_id;
  if coalesce(v_bonus, false) then
    update public.loyalty_memberships set push_bonus_at = now() where id = v_m.id and push_bonus_at is null;
    if found then
      v_res := public._loyalty_add_points(v_m.id, 1, null, 'push_bonus', 'Notifications activées', null);
      return jsonb_build_object('ok', true, 'bonus', 1, 'balance', v_res->'balance', 'rewards', coalesce(v_res->'rewards', '[]'::jsonb));
    end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.merchant_set_push_bonus(p_enabled boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update public.loyalty_programs set push_bonus = coalesce(p_enabled, false) where establishment_id = auth.uid();
  if not found then return jsonb_build_object('error', 'no_program'); end if;
  return jsonb_build_object('ok', true, 'push_bonus', coalesce(p_enabled, false));
end $$;
revoke execute on function public.merchant_set_push_bonus(boolean) from anon, public;
grant execute on function public.merchant_set_push_bonus(boolean) to authenticated;
