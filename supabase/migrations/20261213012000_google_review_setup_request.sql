-- Allow clients to ask Stamup Super Admin to set up their Google Business Profile review link in one click,
-- even if the Credits module is not separately enabled.

create or replace function public.client_request_google_review_setup()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.butcher_profiles;
  v_existing uuid;
  v_new_id uuid;
begin
  if v_uid is null then
    raise exception 'auth_required';
  end if;

  if not (public.client_has_feature(v_uid, 'google_reviews') or public.client_has_feature(v_uid, 'loyalty')) then
    raise exception 'feature_not_enabled';
  end if;

  select * into v_profile from public.butcher_profiles where id = v_uid;

  select id into v_existing
  from public.client_credit_requests
  where client_id = v_uid
    and title = 'Configurer mon lien d’avis Google (Google Business Profile)'
    and status in ('pending', 'in_progress')
  limit 1;

  if v_existing is not null then
    return jsonb_build_object('ok', true, 'already_requested', true, 'request_id', v_existing);
  end if;

  insert into public.client_credit_requests (
    client_id, title, category, priority, description, status, credits_cost, credits_charged, created_by
  ) values (
    v_uid,
    'Configurer mon lien d’avis Google (Google Business Profile)',
    'seo_update',
    'normal',
    'Demande rapide depuis Avis Google : merci de retrouver et configurer le lien d’avis Google Business Profile pour ' ||
      coalesce(v_profile.business_name, 'mon commerce') ||
      case when coalesce(v_profile.city, '') <> '' then ' (' || v_profile.city || ')' else '' end || '.',
    'pending',
    0,
    false,
    v_uid
  ) returning id into v_new_id;

  return jsonb_build_object('ok', true, 'already_requested', false, 'request_id', v_new_id);
end;
$$;

create or replace function public.admin_set_google_review_url(p_client_id uuid, p_url text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text := nullif(trim(coalesce(p_url, '')), '');
begin
  if not public.is_platform_admin() then
    raise exception 'Forbidden';
  end if;

  update public.butcher_profiles
  set google_review_url = v_url
  where id = p_client_id;

  return jsonb_build_object('ok', true, 'google_review_url', v_url);
end;
$$;

grant execute on function public.client_request_google_review_setup() to authenticated;
grant execute on function public.admin_set_google_review_url(uuid, text) to authenticated;
