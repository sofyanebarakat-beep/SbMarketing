-- One phone number = one card per shop (like one e-mail = one card).
-- A second sign-up with the same number is refused; the customer finds the card with "La retrouver".
do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef('public.public_enroll_loyalty'::regproc) into v_def;
  v_new := replace(v_def,
    $q$    return jsonb_build_object('error','email_exists');
  end if;
$q$,
    $q$    return jsonb_build_object('error','email_exists');
  end if;
  if nullif(trim(coalesce(p_phone, '')), '') is not null and exists (
    select 1 from public.loyalty_memberships
    where establishment_id = v_program.establishment_id and not is_test
      and regexp_replace(phone, '[^0-9+]', '', 'g') = regexp_replace(trim(p_phone), '[^0-9+]', '', 'g')) then
    return jsonb_build_object('error','phone_exists');
  end if;
$q$);
  if v_new = v_def then raise exception 'email_exists block not found in public_enroll_loyalty'; end if;
  execute v_new;
end $$;

create unique index if not exists loyalty_memberships_phone_key
  on public.loyalty_memberships (establishment_id, regexp_replace(phone, '[^0-9+]', '', 'g'), is_test) where phone is not null;
