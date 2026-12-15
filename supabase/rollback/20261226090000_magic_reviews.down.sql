-- Undoes 20261226090000_magic_reviews.sql. Put the previous card and dashboard back first.
-- client_notifications.kind stays: three older functions need it.
create or replace function public._queue_loyalty_progress_emails()
returns trigger language plpgsql security definer set search_path=public as $$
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
  if v_settings.google_review_enabled and v_visits>=v_settings.review_after_visits
     and exists(select 1 from public.butcher_profiles where id=new.establishment_id and google_review_url is not null) then
    insert into public.loyalty_email_events(establishment_id,membership_id,event_type,send_after)
    values(new.establishment_id,new.id,'google_review',now()+make_interval(mins=>v_settings.review_delay_minutes)) on conflict do nothing;
  end if;
  return new;
end $$;
drop function if exists public.loyalty_email_stop(uuid);
drop function if exists public.loyalty_email_click(uuid);
drop function if exists public.public_loyalty_review_opened(text, text);
drop function if exists public.save_my_magic_reviews(boolean, text, integer, boolean, integer, text);
alter table public.loyalty_email_events drop column if exists clicked_at;
alter table public.loyalty_memberships drop column if exists review_clicked_at;
alter table public.loyalty_automation_settings drop column if exists review_message, drop column if exists review_email_enabled;
alter table public.loyalty_automation_settings alter column review_delay_minutes set default 5, alter column review_after_visits set default 3;
notify pgrst, 'reload schema';
