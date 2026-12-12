-- Smarter Wallet notifications and nearby merchant reminders.
alter table public.loyalty_wallet_passes
  add column if not exists last_rewards integer;

create or replace function public._loyalty_wallet_profile_changed()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if (old.business_name,old.logo_url,old.image_url,old.latitude,old.longitude)
    is distinct from
     (new.business_name,new.logo_url,new.image_url,new.latitude,new.longitude) then
    perform public._loyalty_wallet_enqueue_shop(new.id,'merchant_profile_changed');
  end if;
  return new;
end $$;

-- Give existing saved passes a reward baseline without sending a notification.
update public.loyalty_wallet_passes w
set last_rewards = (
  select count(*)::integer
  from public.loyalty_rewards r
  where r.membership_id=w.membership_id
    and r.status='available'
    and r.is_test=false
)
where w.last_rewards is null;

notify pgrst,'reload schema';
