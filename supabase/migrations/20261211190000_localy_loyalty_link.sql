-- SB Localy <-> digital loyalty card: a Localy business sees its loyalty status in its space and can ask for access.
-- One login for both: when SB Marketing opens loyalty access for the same e-mail, the loyalty-admin function
-- reuses the Localy account (it adds the butcher_profiles row) instead of creating a second account.

create or replace function public.localy_my_loyalty()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'has_access', exists (select 1 from public.butcher_profiles where id = auth.uid()),
    'program_status', (select p.status from public.loyalty_programs p where p.establishment_id = auth.uid() order by p.updated_at desc nulls last limit 1),
    'request', (select jsonb_build_object('created_at', l.created_at, 'status', l.status)
                from public.loyalty_access_leads l
                where lower(l.email) = lower(auth.jwt() ->> 'email')
                order by l.created_at desc limit 1))
$$;
revoke all on function public.localy_my_loyalty() from public, anon;
grant execute on function public.localy_my_loyalty() to authenticated;

-- Creates the access request from the listing, so it appears in /loyalty/admin/ "Demandes d'accès".
create or replace function public.localy_request_loyalty(p_message text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.localy_listings; v_email text := lower(auth.jwt() ->> 'email'); v_lead public.loyalty_access_leads;
begin
  select * into v from public.localy_listings where owner_id = auth.uid();
  if v.id is null then raise exception 'listing_not_found'; end if;
  if exists (select 1 from public.butcher_profiles where id = auth.uid()) then return jsonb_build_object('status', 'has_access'); end if;
  select * into v_lead from public.loyalty_access_leads where lower(email) = v_email and status not in ('closed') order by created_at desc limit 1;
  if v_lead.id is not null then return jsonb_build_object('status', 'already_requested', 'created_at', v_lead.created_at); end if;
  insert into public.loyalty_access_leads (business_name, full_name, email, phone, location, language, status, source)
  values (
    left(coalesce(nullif(trim(v.business_name), ''), 'Entreprise SB Localy'), 120),
    left(coalesce(nullif(trim(v.contact_name), ''), nullif(trim(v.business_name), ''), 'Contact SB Localy'), 120),
    v_email,
    coalesce(nullif(trim(v.contact_phone), ''), nullif(trim(v.phone), ''), '—'),
    coalesce(nullif(trim(concat_ws(', ', nullif(trim(v.address), ''), nullif(trim(v.city), ''))), ''), 'Non renseignée'),
    'fr', 'new',
    left('SB Localy' || coalesce(' — ' || nullif(trim(p_message), ''), ''), 200))
  returning * into v_lead;
  return jsonb_build_object('status', 'requested', 'created_at', v_lead.created_at);
end $$;
revoke all on function public.localy_request_loyalty(text) from public, anon;
grant execute on function public.localy_request_loyalty(text) to authenticated;

notify pgrst, 'reload schema';
