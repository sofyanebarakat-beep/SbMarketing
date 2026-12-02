-- Marketing e-mail tracking: opens (pixel), clicks (redirect), sign-ups (account created).
alter table public.butcher_marketing_sends
  add column if not exists opened_at timestamptz,
  add column if not exists open_count integer not null default 0,
  add column if not exists clicked_at timestamptz,
  add column if not exists click_count integer not null default 0,
  add column if not exists last_clicked_url text;

-- Called by the public tracking edge function (service role only).
create or replace function public.track_butcher_marketing(p_send uuid, p_event text, p_url text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_event = 'open' then
    update butcher_marketing_sends set opened_at = coalesce(opened_at, now()), open_count = open_count + 1 where id = p_send;
  elsif p_event = 'click' then
    update butcher_marketing_sends set clicked_at = coalesce(clicked_at, now()), click_count = click_count + 1,
      opened_at = coalesce(opened_at, now()), last_clicked_url = left(p_url, 500) where id = p_send;
  end if;
end $$;
revoke all on function public.track_butcher_marketing(uuid, text, text) from public, anon, authenticated;
grant execute on function public.track_butcher_marketing(uuid, text, text) to service_role;

-- Super admin view: every marketing send with open / click / sign-up status.
create or replace function public.admin_marketing_tracking()
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_platform_admin() then raise exception 'forbidden'; end if;
  return coalesce((
    select jsonb_agg(row_to_json(t) order by t.created_at desc) from (
      select s.id, s.created_at, s.recipient, s.subject, s.status, s.error_message,
             s.opened_at, s.open_count, s.clicked_at, s.click_count, s.last_clicked_url,
             c.business_name, c.unsubscribed_at,
             u.created_at as signed_up_at, p.business_name as signup_business, p.id as signup_butcher_id
      from butcher_marketing_sends s
      left join butcher_marketing_contacts c on c.id = s.contact_id
      left join lateral (
        select au.id, au.created_at from auth.users au
        where (lower(au.email) = lower(s.recipient) or au.raw_user_meta_data->>'mk' = s.id::text)
          and au.created_at >= s.created_at - interval '1 hour'
        order by au.created_at limit 1
      ) u on true
      left join butcher_profiles p on p.id = u.id
      limit 1000
    ) t), '[]'::jsonb);
end $$;
revoke all on function public.admin_marketing_tracking() from public, anon;
grant execute on function public.admin_marketing_tracking() to authenticated;
notify pgrst, 'reload schema';
