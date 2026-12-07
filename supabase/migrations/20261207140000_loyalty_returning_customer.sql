-- A customer whose phone no longer remembers the card (cleared data, new phone) finds it with
-- their e-mail only. Counts today's visit like a scan; returns null when the e-mail has no card.
create or replace function public.public_loyalty_return(p_public_token text, p_email text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_program public.loyalty_programs; v_member public.loyalty_memberships; v_visit jsonb;
begin
  select * into v_program from public.loyalty_programs where public_token = p_public_token and status = 'active';
  if v_program.id is null then raise exception 'programme_unavailable'; end if;
  select * into v_member from public.loyalty_memberships
    where establishment_id = v_program.establishment_id and lower(email) = lower(trim(coalesce(p_email,''))) and not is_test;
  if v_member.id is null then return null; end if;
  v_visit := public._loyalty_record_visit(v_program.id, v_member.id);
  return public._loyalty_card_json(v_member.id)
    || jsonb_build_object('member_token', v_member.member_token, 'is_new', false, 'visit', v_visit);
end $$;
revoke all on function public.public_loyalty_return(text,text) from public;
grant execute on function public.public_loyalty_return(text,text) to anon, authenticated;
notify pgrst, 'reload schema';
