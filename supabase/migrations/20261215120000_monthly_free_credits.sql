-- Stamup: every shop gets free credits each calendar month (10 by default), refilled automatically.
-- Unused free credits do not add up. Free credits are used first; credits above the monthly quota
-- (bought or offered by the admin) carry over and never expire.

alter table public.client_credit_balances
  add column if not exists monthly_free integer not null default 10 check (monthly_free >= 0),
  add column if not exists period_start date;

-- Creates missing balances and refills the ones whose month is over. Safe to run any number of times.
-- p_client_id null = every shop.
create or replace function public._refill_monthly_credits(p_client_id uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_month date := date_trunc('month', now() at time zone 'Europe/Paris')::date;
begin
  insert into public.client_credit_balances (client_id, credits_total, credits_used, plan_label, period_start)
  select p.id, 10, 0, '10 crédits offerts par mois', v_month
  from public.butcher_profiles p
  where p_client_id is null or p.id = p_client_id
  on conflict (client_id) do nothing;

  update public.client_credit_balances
  set credits_total = monthly_free + greatest(0, least(credits_total - monthly_free, credits_total - credits_used)),
      credits_used = 0,
      period_start = v_month,
      updated_at = now()
  where (p_client_id is null or client_id = p_client_id)
    and (period_start is null or period_start < v_month);
end;
$$;

revoke all on function public._refill_monthly_credits(uuid) from public, anon, authenticated;

-- A shop's first request used to create a balance of 0 credits: the 10 free credits vanished.
-- Same function as before, except that the balance is created / refilled first.
create or replace function public.admin_update_credit_request(
  p_request_id uuid,
  p_status text,
  p_credits_cost integer,
  p_admin_reply text
)
returns public.client_credit_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cur public.client_credit_requests;
  v_next public.client_credit_requests;
  v_cost integer := greatest(coalesce(p_credits_cost, 1), 0);
  v_should_charge boolean := p_status in ('in_progress', 'in_review', 'completed');
  v_status_label text;
begin
  if not public.is_platform_admin() then
    raise exception 'Forbidden';
  end if;

  select * into v_cur from public.client_credit_requests where id = p_request_id for update;
  if v_cur.id is null then
    raise exception 'Request not found';
  end if;

  perform public._refill_monthly_credits(v_cur.client_id);

  if v_should_charge and not v_cur.credits_charged then
    update public.client_credit_balances
    set credits_used = credits_used + v_cost,
        updated_by = auth.uid(),
        updated_at = now()
    where client_id = v_cur.client_id;
  elsif v_should_charge and v_cur.credits_charged and v_cost <> v_cur.credits_cost then
    update public.client_credit_balances
    set credits_used = greatest(0, credits_used - v_cur.credits_cost + v_cost),
        updated_by = auth.uid(),
        updated_at = now()
    where client_id = v_cur.client_id;
  elsif not v_should_charge and v_cur.credits_charged then
    update public.client_credit_balances
    set credits_used = greatest(0, credits_used - v_cur.credits_cost),
        updated_by = auth.uid(),
        updated_at = now()
    where client_id = v_cur.client_id;
  end if;

  update public.client_credit_requests
  set status = p_status,
      credits_cost = v_cost,
      credits_charged = v_should_charge,
      admin_reply = nullif(trim(p_admin_reply), ''),
      updated_by = auth.uid(),
      updated_at = now()
  where id = p_request_id
  returning * into v_next;

  v_status_label := case p_status
    when 'in_progress' then 'En cours'
    when 'in_review' then 'Prêt à vérifier'
    when 'completed' then 'Terminée'
    when 'cancelled' then 'Annulée'
    else 'Mise à jour'
  end;

  insert into public.client_notifications (client_id, kind, title, body, route)
  values (
    v_cur.client_id,
    'credit_request',
    'Demande « ' || left(v_cur.title, 80) || ' » : ' || v_status_label,
    coalesce(nullif(trim(p_admin_reply), ''), 'Votre demande a été mise à jour par notre équipe.'),
    '#credits'
  );

  return v_next;
end;
$$;

-- Shops whose balance was created at 0 by the bug above get this month's free credits back;
-- what they already used this month still counts.
update public.client_credit_balances
set credits_total = monthly_free,
    period_start = date_trunc('month', now() at time zone 'Europe/Paris')::date
where credits_total = 0 and period_start is null;

-- Other existing balances keep their current numbers until the next 1st of the month.
update public.client_credit_balances
set period_start = date_trunc('month', now() at time zone 'Europe/Paris')::date
where period_start is null;

select public._refill_monthly_credits();

-- Every hour, so the refill lands just after midnight in Paris on the 1st, new shops get their
-- balance quickly, and a missed run catches up by itself.
select cron.schedule('stamup-monthly-credits', '5 * * * *', 'select public._refill_monthly_credits()');
