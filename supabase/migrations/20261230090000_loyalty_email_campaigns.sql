-- E-mail marketing: one offer sent by a shop to its loyalty customers. Only customers who agreed to the shop's e-mails,
-- checked when the campaign is made and again when each e-mail leaves. The sending itself is in _shared/email-campaign.ts.
create table if not exists public.loyalty_email_campaigns (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.butcher_profiles(id) on delete cascade,
  subject text not null check (char_length(subject) between 2 and 80),
  badge text not null check (char_length(badge) between 1 and 32),
  body text not null check (char_length(body) between 2 and 1000),
  audience text not null check (audience in ('all','top10','inactive30','new30')),
  recipients integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists loyalty_email_campaigns_shop on public.loyalty_email_campaigns (establishment_id, created_at desc);
-- One line per customer. Its id is the key of the unsubscribe link. A batch is always sent whole, under one key, so a
-- second attempt cannot deliver twice.
create table if not exists public.loyalty_email_sends (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.loyalty_email_campaigns(id) on delete cascade,
  membership_id uuid not null references public.loyalty_memberships(id) on delete cascade,
  batch integer not null,
  status text not null default 'pending' check (status in ('pending','sending','sent','failed','cancelled')),
  attempts integer not null default 0,
  claimed_at timestamptz,
  sent_at timestamptz,
  error text,
  unique (campaign_id, membership_id)
);
create index if not exists loyalty_email_sends_member on public.loyalty_email_sends (membership_id);
create index if not exists loyalty_email_sends_todo on public.loyalty_email_sends (campaign_id, batch) where status in ('pending','sending');
alter table public.loyalty_email_campaigns enable row level security;
alter table public.loyalty_email_sends enable row level security;
revoke all on public.loyalty_email_campaigns, public.loyalty_email_sends from public, anon, authenticated;
grant all on public.loyalty_email_campaigns, public.loyalty_email_sends to service_role;

create or replace function public._loyalty_email_agreed(p_membership uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select consent_status from public.loyalty_consents where membership_id = p_membership and consent_type = 'email_marketing' order by recorded_at desc limit 1), false)
$$;
-- Same groups as the phone notifications. One e-mail per address.
create or replace function public._loyalty_email_audience(p_shop uuid, p_audience text) returns table (membership_id uuid)
language sql stable security definer set search_path = public as $$
  select distinct on (lower(m.email)) m.id from public._loyalty_push_audience(p_shop, p_audience) a join public.loyalty_memberships m on m.id = a.membership_id
  where not m.is_test and m.email like '%_@_%' and public._loyalty_email_agreed(m.id) order by lower(m.email), m.enrolled_at
$$;
create or replace function public._loyalty_email_used(p_shop uuid) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.loyalty_email_sends s join public.loyalty_email_campaigns c on c.id = s.campaign_id
  where c.establishment_id = p_shop and s.status in ('pending','sending','sent')
    and c.created_at >= date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'
$$;
-- The free pack includes 100 e-mails a month; null = no limit.
create or replace function public._loyalty_email_limit(p_shop uuid) returns integer
language sql stable security definer set search_path = public as $$
  select case when coalesce((select pack from public.client_feature_access where client_id = p_shop), 'stamp') = 'stamp' then 100 end
$$;

create or replace function public.merchant_email_info() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_shop uuid := auth.uid();
begin
  if v_shop is null or not exists (select 1 from public.butcher_profiles where id = v_shop) then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object('used', public._loyalty_email_used(v_shop), 'limit', public._loyalty_email_limit(v_shop),
    'audiences', (select jsonb_object_agg(a, (select count(*) from public._loyalty_email_audience(v_shop, a))) from unnest(array['all','top10','inactive30','new30']) a));
end $$;

create or replace function public.merchant_email_create(p_subject text, p_badge text, p_body text, p_audience text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_shop uuid := auth.uid(); v_id uuid; v_total integer; v_limit integer; v_used integer;
  v_subject text := trim(regexp_replace(coalesce(p_subject, ''), '[[:cntrl:]]+', ' ', 'g')); v_badge text := trim(regexp_replace(coalesce(p_badge, ''), '[[:cntrl:]]+', ' ', 'g')); v_body text := trim(coalesce(p_body, ''));
begin
  if v_shop is null or not exists (select 1 from public.butcher_profiles where id = v_shop) then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.loyalty_programs where establishment_id = v_shop and status = 'active') then return jsonb_build_object('error', 'program_not_active'); end if;
  if char_length(v_subject) not between 2 and 80 then return jsonb_build_object('error', 'invalid_subject'); end if;
  if char_length(v_body) not between 2 and 1000 then return jsonb_build_object('error', 'invalid_body'); end if;
  if p_audience is null or p_audience not in ('all','top10','inactive30','new30') then return jsonb_build_object('error', 'invalid_audience'); end if;
  perform pg_advisory_xact_lock(hashtextextended('email_campaign:' || v_shop::text, 0)); -- two clicks are counted one after the other
  if exists (select 1 from public.loyalty_email_campaigns where establishment_id = v_shop and subject = v_subject and body = v_body and created_at > now() - interval '10 minutes') then return jsonb_build_object('error', 'already_sent'); end if;
  if (select count(*) from public.loyalty_email_campaigns where establishment_id = v_shop and created_at > now() - interval '24 hours') >= 3 then return jsonb_build_object('error', 'daily_limit'); end if;
  select count(*) into v_total from public._loyalty_email_audience(v_shop, p_audience);
  if v_total = 0 then return jsonb_build_object('error', 'empty_audience'); end if;
  v_limit := public._loyalty_email_limit(v_shop); v_used := public._loyalty_email_used(v_shop);
  if v_limit is not null and v_used + v_total > v_limit then return jsonb_build_object('error', 'monthly_limit', 'left', greatest(0, v_limit - v_used), 'recipients', v_total); end if;
  insert into public.loyalty_email_campaigns (establishment_id, subject, badge, body, audience, recipients)
  values (v_shop, v_subject, coalesce(nullif(left(v_badge, 32), ''), 'OFFRE FIDÉLITÉ'), v_body, p_audience, v_total) returning id into v_id;
  insert into public.loyalty_email_sends (campaign_id, membership_id, batch)
  select v_id, a.membership_id, (row_number() over (order by a.membership_id) - 1) / 100 from public._loyalty_email_audience(v_shop, p_audience) a;
  return jsonb_build_object('id', v_id, 'recipients', v_total);
end $$;

-- Server only: the next batch to send, of one campaign or of any.
create or replace function public.loyalty_email_batch_claim(p_campaign uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_camp public.loyalty_email_campaigns; v_batch integer; v_out jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('loyalty_email_batch_claim', 0)); -- one run at a time chooses a batch
  select s.campaign_id, s.batch into v_camp.id, v_batch from public.loyalty_email_sends s
  where (p_campaign is null or s.campaign_id = p_campaign) and s.attempts < 4
    and (s.status = 'pending' and (s.claimed_at is null or s.claimed_at < now() - interval '4 minutes') or s.status = 'sending' and s.claimed_at < now() - interval '10 minutes')
  order by s.campaign_id, s.batch limit 1;
  if v_batch is null then return null; end if;
  select * into v_camp from public.loyalty_email_campaigns where id = v_camp.id;
  -- The agreement may have been withdrawn since the campaign was made.
  update public.loyalty_email_sends s set status = 'cancelled' from public.loyalty_memberships m
  where s.campaign_id = v_camp.id and s.batch = v_batch and s.status in ('pending','sending') and m.id = s.membership_id and (m.status <> 'active' or m.email is null or not public._loyalty_email_agreed(m.id));
  update public.loyalty_email_sends set status = 'sending', attempts = attempts + 1, claimed_at = now() where campaign_id = v_camp.id and batch = v_batch and status in ('pending','sending');
  select jsonb_build_object('campaign', v_camp.id, 'batch', v_batch, 'subject', v_camp.subject, 'badge', v_camp.badge, 'body', v_camp.body,
    'shop', b.business_name, 'city', b.city, 'logo', b.logo_url, 'public_token', p.public_token, 'required', coalesce(v.points_required, 10), 'reward', v.reward_description,
    'to', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'email', m.email, 'member_token', m.member_token, 'points', m.points_balance) order by s.id)
      from public.loyalty_email_sends s join public.loyalty_memberships m on m.id = s.membership_id where s.campaign_id = v_camp.id and s.batch = v_batch and s.status = 'sending'), '[]'::jsonb))
  into v_out from public.butcher_profiles b join public.loyalty_programs p on p.establishment_id = b.id
    left join lateral (select points_required, reward_description from public.loyalty_program_versions where program_id = p.id order by version_number desc limit 1) v on true
  where b.id = v_camp.establishment_id limit 1;
  return v_out;
end $$;
create or replace function public.loyalty_email_batch_done(p_campaign uuid, p_batch integer, p_result text, p_error text default null) returns void
language sql security definer set search_path = public as $$
  -- 'retry' waits for the next run, four attempts at most.
  update public.loyalty_email_sends set status = case when p_result = 'sent' then 'sent' when p_result = 'retry' and attempts < 4 then 'pending' else 'failed' end,
    sent_at = case when p_result = 'sent' then now() end, error = left(p_error, 200)
  where campaign_id = p_campaign and batch = p_batch and status = 'sending'
$$;

-- The unsubscribe link of every loyalty e-mail: also those of a campaign.
create or replace function public.loyalty_email_stop(p_event uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_member uuid;
begin
  select membership_id into v_member from public.loyalty_email_events where id = p_event;
  if v_member is null then select membership_id into v_member from public.loyalty_email_sends where id = p_event; end if;
  if v_member is null then return false; end if;
  update public.loyalty_consents set consent_status = false, recorded_at = now() where membership_id = v_member and consent_type = 'email_marketing' and consent_status;
  update public.loyalty_email_events set status = 'cancelled' where membership_id = v_member and status in ('pending', 'failed');
  update public.loyalty_email_sends set status = 'cancelled' where membership_id = v_member and status = 'pending';
  return true;
end $$;

revoke all on function public._loyalty_email_agreed(uuid), public._loyalty_email_audience(uuid, text), public._loyalty_email_used(uuid), public._loyalty_email_limit(uuid),
  public.merchant_email_info(), public.merchant_email_create(text, text, text, text), public.loyalty_email_batch_claim(uuid), public.loyalty_email_batch_done(uuid, integer, text, text), public.loyalty_email_stop(uuid) from public, anon, authenticated;
grant execute on function public.merchant_email_info(), public.merchant_email_create(text, text, text, text) to authenticated;
grant execute on function public.loyalty_email_batch_claim(uuid), public.loyalty_email_batch_done(uuid, integer, text, text), public.loyalty_email_stop(uuid) to service_role;
