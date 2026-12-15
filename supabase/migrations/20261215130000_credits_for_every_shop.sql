-- Stamup: every shop has free credits and sees the request form, but the credits feature was off by
-- default, so RLS refused the request ("Envoi impossible pour le moment sur ce compte").
-- Credits are now available to every shop. Rows stay limited to client_id = auth.uid().

create or replace function public.client_has_feature(p_client_id uuid, p_feature text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case p_feature
    when 'loyalty' then coalesce((select loyalty from public.client_feature_access where client_id = p_client_id), true)
    when 'analytics' then coalesce((select analytics from public.client_feature_access where client_id = p_client_id), false)
    when 'seo_geo' then coalesce((select seo_geo from public.client_feature_access where client_id = p_client_id), false)
    when 'social_media' then coalesce((select social_media from public.client_feature_access where client_id = p_client_id), false)
    when 'content_calendar' then coalesce((select content_calendar from public.client_feature_access where client_id = p_client_id), false)
    when 'credits' then true
    when 'google_reviews' then coalesce((select google_reviews from public.client_feature_access where client_id = p_client_id), false)
    when 'ads' then coalesce((select ads from public.client_feature_access where client_id = p_client_id), false)
    when 'team' then coalesce((select team from public.client_feature_access where client_id = p_client_id), false)
    when 'support_chat' then coalesce((select support_chat from public.client_feature_access where client_id = p_client_id), false)
    else false
  end;
$$;
