-- Stamup · Magic Avis: a review page on the customer's card after a scan, then one thank-you e-mail the next day.
-- The e-mail only goes to customers who agreed to receive e-mails, once per card, and each e-mail can be stopped in one click.
-- Every customer is asked the same way and nothing is offered in exchange: Google forbids the opposite.
-- Also repairs three functions that write client_notifications.kind, a column that never existed.
-- Safe to run more than once. Undo: supabase/rollback/20261226090000_magic_reviews.down.sql

alter table public.client_notifications add column if not exists kind text;

alter table public.loyalty_automation_settings
  add column if not exists review_email_enabled boolean not null default true,
  add column if not exists review_message text check (char_length(review_message) between 10 and 400);
alter table public.loyalty_automation_settings alter column review_delay_minutes set default 1440, alter column review_after_visits set default 1;
update public.loyalty_automation_settings set review_delay_minutes = 1440 where review_delay_minutes = 5; -- the old default, that nobody could change
alter table public.loyalty_memberships add column if not exists review_clicked_at timestamptz;
alter table public.loyalty_email_events add column if not exists clicked_at timestamptz;

create or replace function public.save_my_magic_reviews(p_enabled boolean, p_url text, p_after_visits integer, p_email_enabled boolean, p_delay_days integer, p_message text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_url text := nullif(btrim(coalesce(p_url, '')), ''); v_message text := nullif(btrim(coalesce(p_message, '')), '');
begin
  if v_user is null or not exists (select 1 from public.butcher_profiles where id = v_user) then raise exception 'merchant_auth_required'; end if;
  if v_url is not null and v_url !~ '^https://([a-z0-9-]+\.)*google\.[a-z.]{2,6}/|^https://g\.page/|^https://maps\.app\.goo\.gl/' then raise exception 'invalid_google_review_url'; end if;
  if coalesce(p_enabled, false) and v_url is null then raise exception 'review_url_required'; end if;
  if p_after_visits is null or p_after_visits not between 1 and 50 then raise exception 'invalid_review_threshold'; end if;
  if p_delay_days is null or p_delay_days not between 1 and 7 then raise exception 'invalid_delay'; end if;
  if v_message is not null and char_length(v_message) not between 10 and 400 then raise exception 'invalid_message'; end if;
  update public.butcher_profiles set google_review_url = v_url, updated_at = now() where id = v_user;
  insert into public.loyalty_automation_settings (establishment_id, google_review_enabled, review_after_visits, review_email_enabled, review_delay_minutes, review_message, updated_at)
  values (v_user, coalesce(p_enabled, false), p_after_visits, coalesce(p_email_enabled, false), p_delay_days * 1440, v_message, now())
  on conflict (establishment_id) do update set google_review_enabled = excluded.google_review_enabled, review_after_visits = excluded.review_after_visits,
    review_email_enabled = excluded.review_email_enabled, review_delay_minutes = excluded.review_delay_minutes, review_message = excluded.review_message, updated_at = now();
  -- Switched off: e-mails not sent yet are dropped. They are planned again at the next visit if it is switched back on.
  if not (coalesce(p_enabled, false) and coalesce(p_email_enabled, false)) then
    delete from public.loyalty_email_events where establishment_id = v_user and event_type = 'google_review' and status in ('pending', 'failed');
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public._queue_loyalty_progress_emails()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_required integer; v_settings public.loyalty_automation_settings; v_cycle integer; v_visits integer;
begin
  if new.points_balance=old.points_balance or new.email is null then return new; end if;
  if not exists(select 1 from public.loyalty_consents where membership_id=new.id and consent_type='email_marketing' and consent_status) then return new; end if;
  select v.points_required into v_required from public.loyalty_programs p
    join lateral(select points_required from public.loyalty_program_versions where program_id=p.id order by version_number desc limit 1)v on true
    where p.establishment_id=new.establishment_id;
  if v_required is null then return new; end if;
  insert into public.loyalty_automation_settings(establishment_id) values(new.establishment_id) on conflict do nothing;
  select * into v_settings from public.loyalty_automation_settings where establishment_id=new.establishment_id;
  v_cycle:=(select count(*)::integer from public.loyalty_rewards where membership_id=new.id);
  v_visits:=(select count(*)::integer from public.loyalty_visits where membership_id=new.id and status='approved' and not is_test);
  if new.points_balance=v_required-2 and v_settings.near_reward_enabled then
    insert into public.loyalty_email_events(establishment_id,membership_id,event_type,cycle)
    values(new.establishment_id,new.id,'near_reward',v_cycle) on conflict do nothing;
  end if;
  if new.points_balance>=v_required and v_settings.reward_unlocked_enabled then
    insert into public.loyalty_email_events(establishment_id,membership_id,event_type,cycle)
    values(new.establishment_id,new.id,'reward_unlocked',v_cycle) on conflict do nothing;
  end if;
  if v_settings.google_review_enabled and v_settings.review_email_enabled and not new.is_test and new.review_clicked_at is null
     and v_visits>=v_settings.review_after_visits
     and exists(select 1 from public.butcher_profiles where id=new.establishment_id and google_review_url is not null) then
    insert into public.loyalty_email_events(establishment_id,membership_id,event_type,send_after)
    values(new.establishment_id,new.id,'google_review',now()+make_interval(mins=>v_settings.review_delay_minutes)) on conflict do nothing;
  end if;
  return new;
end $$;

-- The customer opened Google's review page from the card: no e-mail is needed any more.
create or replace function public.public_loyalty_review_opened(p_public_token text, p_member_token text)
returns void language plpgsql security definer set search_path = public as $$
declare v_member public.loyalty_memberships;
begin
  v_member := public._loyalty_member_by_token(p_public_token, p_member_token);
  if v_member.id is null then return; end if;
  update public.loyalty_memberships set review_clicked_at = now() where id = v_member.id and review_clicked_at is null;
  update public.loyalty_email_events set status = 'cancelled' where membership_id = v_member.id and event_type = 'google_review' and status in ('pending', 'failed');
end $$;

-- ---------- Server only: links of an e-mail. Its random id is the key. ----------
create or replace function public.loyalty_email_click(p_event uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_event public.loyalty_email_events;
begin
  update public.loyalty_email_events set clicked_at = coalesce(clicked_at, now()) where id = p_event and event_type = 'google_review' returning * into v_event;
  if v_event.id is null then return null; end if;
  update public.loyalty_memberships set review_clicked_at = now() where id = v_event.membership_id and review_clicked_at is null;
  return (select google_review_url from public.butcher_profiles where id = v_event.establishment_id);
end $$;

create or replace function public.loyalty_email_stop(p_event uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_member uuid;
begin
  select membership_id into v_member from public.loyalty_email_events where id = p_event;
  if v_member is null then return false; end if;
  update public.loyalty_consents set consent_status = false, recorded_at = now() where membership_id = v_member and consent_type = 'email_marketing' and consent_status;
  update public.loyalty_email_events set status = 'cancelled' where membership_id = v_member and status in ('pending', 'failed');
  return true;
end $$;

revoke all on function public.save_my_magic_reviews(boolean, text, integer, boolean, integer, text), public._queue_loyalty_progress_emails(),
  public.public_loyalty_review_opened(text, text), public.loyalty_email_click(uuid), public.loyalty_email_stop(uuid) from public, anon, authenticated;
grant execute on function public.save_my_magic_reviews(boolean, text, integer, boolean, integer, text) to authenticated;
grant execute on function public.public_loyalty_review_opened(text, text) to anon, authenticated;
grant execute on function public.loyalty_email_click(uuid), public.loyalty_email_stop(uuid) to service_role;

notify pgrst, 'reload schema';
