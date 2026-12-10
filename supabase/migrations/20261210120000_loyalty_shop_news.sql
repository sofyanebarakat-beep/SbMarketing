-- Shop news on the loyalty card: a short message ("New menu this week") that customers see when they open their card.
-- Kept apart from get_public_loyalty_program so it does not depend on other pending card migrations.
-- Safe to run more than once.

alter table public.loyalty_programs
  add column if not exists news_message text check (news_message is null or char_length(news_message) <= 200),
  add column if not exists news_updated_at timestamptz;

-- The shop saves (or clears, with an empty text) its own message.
create or replace function public.save_my_card_news(p_message text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_message text := nullif(btrim(coalesce(p_message, '')), '');
begin
  if v_user is null then raise exception 'merchant_auth_required'; end if;
  if char_length(v_message) > 200 then raise exception 'news_too_long'; end if;
  update public.loyalty_programs
    set news_message = v_message, news_updated_at = case when v_message is null then null else now() end, updated_at = now()
    where establishment_id = v_user;
  if not found then raise exception 'programme_not_found'; end if;
  insert into public.loyalty_audit_logs(establishment_id, actor_id, event_type, entity_reference, metadata)
  values (v_user, v_user, 'card_news_updated', v_user::text, jsonb_build_object('cleared', v_message is null));
  return jsonb_build_object('message', v_message);
end $$;
revoke all on function public.save_my_card_news(text) from public, anon;
grant execute on function public.save_my_card_news(text) to authenticated;

-- Read by the public card page. Returns only the message and its date.
create or replace function public.public_loyalty_news(p_public_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('message', news_message, 'updated_at', news_updated_at)
  from public.loyalty_programs
  where public_token = p_public_token and status in ('active', 'suspended') and news_message is not null
$$;
revoke all on function public.public_loyalty_news(text) from public;
grant execute on function public.public_loyalty_news(text) to anon, authenticated;

notify pgrst, 'reload schema';
