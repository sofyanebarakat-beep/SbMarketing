-- Butcher client operations: monthly credits, manual analytics and content calendar.
-- Client access is always scoped to auth.uid(); platform admins manage all rows.

create table if not exists public.butcher_credit_settings (
  butcher_id uuid primary key references public.butcher_profiles(id) on delete cascade,
  monthly_allocation integer not null default 15 check (monthly_allocation between 0 and 999),
  updated_at timestamptz not null default now()
);
create table if not exists public.butcher_credit_periods (
  id uuid primary key default gen_random_uuid(), butcher_id uuid not null references public.butcher_profiles(id) on delete cascade,
  period_start date not null, period_end date not null, allocation integer not null check (allocation >= 0),
  adjustment integer not null default 0, created_at timestamptz not null default now(),
  unique (butcher_id, period_start), check (period_end > period_start)
);
create table if not exists public.butcher_maintenance_requests (
  id uuid primary key default gen_random_uuid(), butcher_id uuid not null default auth.uid() references public.butcher_profiles(id) on delete cascade,
  credit_period_id uuid not null references public.butcher_credit_periods(id), title text not null check (char_length(btrim(title)) between 3 and 160),
  category text not null check (category in ('website','text','image','product','design','technical','feature','other')),
  description text not null check (char_length(btrim(description)) between 10 and 5000), page_url text,
  attachments jsonb not null default '[]'::jsonb, status text not null default 'pending'
    check (status in ('pending','in_progress','information_needed','completed','rejected','cancelled')),
  credit_reserved boolean not null default true, credit_deducted boolean not null default false,
  completed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.butcher_request_messages (
  id uuid primary key default gen_random_uuid(), request_id uuid not null references public.butcher_maintenance_requests(id) on delete cascade,
  butcher_id uuid not null references public.butcher_profiles(id) on delete cascade, author_id uuid default auth.uid(),
  author_role text not null check (author_role in ('client','admin','system')), body text not null check (char_length(btrim(body)) between 1 and 3000),
  attachments jsonb not null default '[]'::jsonb, created_at timestamptz not null default now()
);
create table if not exists public.butcher_credit_transactions (
  id uuid primary key default gen_random_uuid(), butcher_id uuid not null references public.butcher_profiles(id) on delete cascade,
  credit_period_id uuid not null references public.butcher_credit_periods(id), request_id uuid references public.butcher_maintenance_requests(id) on delete set null,
  amount integer not null, kind text not null check (kind in ('completion','adjustment')), note text,
  created_by uuid default auth.uid(), created_at timestamptz not null default now()
);
create unique index if not exists butcher_credit_one_completion_idx on public.butcher_credit_transactions(request_id) where kind='completion';

create table if not exists public.butcher_analytics_monthly (
  id uuid primary key default gen_random_uuid(), butcher_id uuid not null references public.butcher_profiles(id) on delete cascade,
  month date not null check (extract(day from month)=1), section text not null check (section in ('website','email')),
  metrics jsonb not null default '{}'::jsonb, top_pages jsonb not null default '[]'::jsonb,
  top_keywords jsonb not null default '[]'::jsonb, campaigns jsonb not null default '[]'::jsonb, history jsonb not null default '{}'::jsonb,
  summary text, recommendations text, next_priorities text, updated_at timestamptz not null default now(),
  unique (butcher_id,month,section)
);
create table if not exists public.butcher_monthly_objectives (
  id uuid primary key default gen_random_uuid(), butcher_id uuid not null references public.butcher_profiles(id) on delete cascade,
  month date not null, title text not null, metric text not null, start_value numeric not null default 0,
  target_value numeric not null, current_value numeric not null default 0, deadline date, comments text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.butcher_content_items (
  id uuid primary key default gen_random_uuid(), butcher_id uuid not null references public.butcher_profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 180), publish_at timestamptz,
  platform text not null, content_type text not null check (content_type in ('post','reel','story','article','promotion','email','google_business')),
  caption text, hashtags text, cta text, media jsonb not null default '[]'::jsonb, publication_url text,
  internal_notes text, client_notes text, status text not null default 'draft'
    check (status in ('draft','preparing','awaiting_approval','changes_requested','approved','scheduled','published')),
  client_visible boolean not null default true, duplicated_from uuid references public.butcher_content_items(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.butcher_content_comments (
  id uuid primary key default gen_random_uuid(), content_id uuid not null references public.butcher_content_items(id) on delete cascade,
  butcher_id uuid not null references public.butcher_profiles(id) on delete cascade, author_id uuid default auth.uid(),
  author_role text not null check (author_role in ('client','admin','system')), body text not null check (char_length(btrim(body)) between 1 and 3000),
  created_at timestamptz not null default now()
);
create table if not exists public.butcher_notifications (
  id uuid primary key default gen_random_uuid(), butcher_id uuid not null references public.butcher_profiles(id) on delete cascade,
  type text not null, title text not null, body text, link text, read_at timestamptz, created_at timestamptz not null default now()
);

create index if not exists butcher_requests_owner_idx on public.butcher_maintenance_requests(butcher_id,created_at desc);
create index if not exists butcher_analytics_owner_month_idx on public.butcher_analytics_monthly(butcher_id,month desc);
create index if not exists butcher_content_owner_date_idx on public.butcher_content_items(butcher_id,publish_at);
create index if not exists butcher_notifications_owner_idx on public.butcher_notifications(butcher_id,created_at desc);

do $$ declare t text; begin foreach t in array array['butcher_credit_settings','butcher_credit_periods','butcher_maintenance_requests','butcher_request_messages','butcher_credit_transactions','butcher_analytics_monthly','butcher_monthly_objectives','butcher_content_items','butcher_content_comments','butcher_notifications'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('grant select,insert,update,delete on public.%I to authenticated',t);
  execute format('drop policy if exists "Owners read %s" on public.%I',t,t);
  execute format('create policy "Owners read %s" on public.%I for select to authenticated using (butcher_id=auth.uid() or public.is_platform_admin())',t,t);
  execute format('drop policy if exists "Admin manages %s" on public.%I',t,t);
  execute format('create policy "Admin manages %s" on public.%I for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin())',t,t);
end loop; end $$;

drop policy if exists "Clients insert request messages" on public.butcher_request_messages;
create policy "Clients insert request messages" on public.butcher_request_messages for insert to authenticated
  with check (butcher_id=auth.uid() and author_id=auth.uid() and author_role='client' and exists(select 1 from public.butcher_maintenance_requests r where r.id=request_id and r.butcher_id=auth.uid()));
drop policy if exists "Clients insert content comments" on public.butcher_content_comments;
create policy "Clients insert content comments" on public.butcher_content_comments for insert to authenticated
  with check (butcher_id=auth.uid() and author_id=auth.uid() and author_role='client' and exists(select 1 from public.butcher_content_items i where i.id=content_id and i.butcher_id=auth.uid() and i.client_visible));
drop policy if exists "Clients update notifications" on public.butcher_notifications;
create policy "Clients update notifications" on public.butcher_notifications for update to authenticated using (butcher_id=auth.uid()) with check (butcher_id=auth.uid());

drop policy if exists "Platform admin reads butcher media" on storage.objects;
create policy "Platform admin reads butcher media" on storage.objects for select to authenticated using (bucket_id='butcher-media' and public.is_platform_admin());
drop policy if exists "Platform admin uploads butcher media" on storage.objects;
create policy "Platform admin uploads butcher media" on storage.objects for insert to authenticated with check (bucket_id='butcher-media' and public.is_platform_admin());
drop policy if exists "Platform admin deletes butcher media" on storage.objects;
create policy "Platform admin deletes butcher media" on storage.objects for delete to authenticated using (bucket_id='butcher-media' and public.is_platform_admin());

create or replace function public.ensure_my_credit_period()
returns public.butcher_credit_periods language plpgsql security definer set search_path=public as $$
declare uid uuid:=auth.uid(); start_on date:=date_trunc('month',current_date)::date; result public.butcher_credit_periods; allocation integer;
begin
  if uid is null or not exists(select 1 from butcher_profiles where id=uid) then raise exception 'forbidden'; end if;
  select monthly_allocation into allocation from butcher_credit_settings where butcher_id=uid;
  allocation:=coalesce(allocation,15);
  insert into butcher_credit_periods(butcher_id,period_start,period_end,allocation) values(uid,start_on,(start_on+interval '1 month')::date,allocation)
  on conflict(butcher_id,period_start) do nothing;
  select * into result from butcher_credit_periods where butcher_id=uid and period_start=start_on;
  return result;
end $$;
grant execute on function public.ensure_my_credit_period() to authenticated;

create or replace function public.get_my_credit_summary()
returns jsonb language plpgsql security definer set search_path=public as $$
declare p butcher_credit_periods; used_n integer; reserved_n integer;
begin
  p:=public.ensure_my_credit_period();
  select count(*) filter(where credit_deducted),count(*) filter(where credit_reserved and not credit_deducted and status not in('rejected','cancelled')) into used_n,reserved_n from butcher_maintenance_requests where credit_period_id=p.id;
  return jsonb_build_object('period_id',p.id,'allocation',p.allocation+p.adjustment,'used',used_n,'reserved',reserved_n,'available',greatest(0,p.allocation+p.adjustment-used_n-reserved_n),'period_start',p.period_start,'period_end',p.period_end,
    'pending',(select count(*) from butcher_maintenance_requests where butcher_id=auth.uid() and status in('pending','in_progress','information_needed')),
    'completed',(select count(*) from butcher_maintenance_requests where butcher_id=auth.uid() and status='completed'));
end $$;
grant execute on function public.get_my_credit_summary() to authenticated;

create or replace function public.submit_maintenance_request(p_title text,p_category text,p_description text,p_page_url text default null,p_attachments jsonb default '[]'::jsonb)
returns uuid language plpgsql security definer set search_path=public as $$
declare p butcher_credit_periods; available_n integer; rid uuid;
begin
  p:=public.ensure_my_credit_period();
  select (p.allocation+p.adjustment)-count(*) filter(where credit_reserved and status not in('rejected','cancelled')) into available_n from butcher_maintenance_requests where credit_period_id=p.id;
  if available_n<=0 then raise exception 'no credits available'; end if;
  insert into butcher_maintenance_requests(butcher_id,credit_period_id,title,category,description,page_url,attachments) values(auth.uid(),p.id,btrim(p_title),p_category,btrim(p_description),nullif(btrim(p_page_url),''),coalesce(p_attachments,'[]')) returning id into rid;
  insert into butcher_request_messages(request_id,butcher_id,author_id,author_role,body) values(rid,auth.uid(),auth.uid(),'client',btrim(p_description));
  return rid;
end $$;
grant execute on function public.submit_maintenance_request(text,text,text,text,jsonb) to authenticated;

create or replace function public.admin_set_maintenance_status(p_request uuid,p_status text,p_message text default null)
returns boolean language plpgsql security definer set search_path=public as $$
declare r butcher_maintenance_requests;
begin
  if not public.is_platform_admin() then raise exception 'forbidden'; end if;
  if p_status not in('pending','in_progress','information_needed','completed','rejected','cancelled') then raise exception 'invalid status'; end if;
  select * into r from butcher_maintenance_requests where id=p_request for update;if r.id is null then raise exception 'not found';end if;
  if r.credit_deducted and p_status<>'completed' then raise exception 'completed requests cannot be reopened'; end if;
  if p_status='completed' and not r.credit_deducted then
    insert into butcher_credit_transactions(butcher_id,credit_period_id,request_id,amount,kind,note) values(r.butcher_id,r.credit_period_id,r.id,-1,'completion','Demande terminée') on conflict do nothing;
  end if;
  update butcher_maintenance_requests set status=p_status,credit_reserved=p_status not in('rejected','cancelled'),credit_deducted=credit_deducted or p_status='completed',completed_at=case when p_status='completed' then coalesce(completed_at,now()) else completed_at end,updated_at=now() where id=r.id;
  if nullif(btrim(coalesce(p_message,'')),'') is not null then insert into butcher_request_messages(request_id,butcher_id,author_id,author_role,body) values(r.id,r.butcher_id,auth.uid(),'admin',btrim(p_message));end if;
  insert into butcher_notifications(butcher_id,type,title,body,link) values(r.butcher_id,'request_status','Mise à jour de votre demande',case p_status when 'completed' then 'Votre demande est terminée.' when 'information_needed' then 'Des informations complémentaires sont nécessaires.' when 'rejected' then 'Votre demande a été refusée.' else 'Le statut de votre demande a été mis à jour.' end,'/dashboard/mes-credits');
  return true;
end $$;
grant execute on function public.admin_set_maintenance_status(uuid,text,text) to authenticated;

create or replace function public.admin_adjust_credit_period(p_period uuid,p_adjustment integer,p_note text default null)
returns boolean language plpgsql security definer set search_path=public as $$
declare p butcher_credit_periods; delta integer;
begin
  if not public.is_platform_admin() then raise exception 'forbidden';end if;
  select * into p from butcher_credit_periods where id=p_period for update;if p.id is null then raise exception 'not found';end if;
  delta:=p_adjustment-p.adjustment;
  if delta<>0 then
    update butcher_credit_periods set adjustment=p_adjustment where id=p.id;
    insert into butcher_credit_transactions(butcher_id,credit_period_id,amount,kind,note) values(p.butcher_id,p.id,delta,'adjustment',coalesce(nullif(btrim(p_note),''),'Ajustement administrateur'));
  end if;
  return true;
end $$;
grant execute on function public.admin_adjust_credit_period(uuid,integer,text) to authenticated;

create or replace function public.respond_to_butcher_content(p_content uuid,p_decision text,p_comment text default null)
returns boolean language plpgsql security definer set search_path=public as $$
declare item butcher_content_items;
begin
  select * into item from butcher_content_items where id=p_content and butcher_id=auth.uid() and client_visible for update;if item.id is null then raise exception 'not found';end if;
  if p_decision not in('approved','changes_requested') then raise exception 'invalid decision';end if;
  if p_decision='changes_requested' and nullif(btrim(coalesce(p_comment,'')),'') is null then raise exception 'comment required';end if;
  update butcher_content_items set status=p_decision,client_notes=coalesce(nullif(btrim(p_comment),''),client_notes),updated_at=now() where id=item.id;
  insert into butcher_content_comments(content_id,butcher_id,author_id,author_role,body) values(item.id,item.butcher_id,auth.uid(),'client',case when p_decision='approved' then 'Contenu validé.' else btrim(p_comment) end);
  return true;
end $$;
grant execute on function public.respond_to_butcher_content(uuid,text,text) to authenticated;

create or replace function public.admin_butcher_overview()
returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode='42501';end if;
  return jsonb_build_object(
    'butchers',(select count(*) from butcher_profiles),'published',(select count(*) from butcher_profiles where published),
    'programs_active',(select count(*) from loyalty_programs where status::text='active'),'members',(select count(*) from loyalty_memberships where not is_test),
    'visits_30d',(select count(*) from loyalty_visits where not is_test and requested_at>now()-interval '30 days'),'visits_pending',(select count(*) from loyalty_visits where not is_test and status::text='pending'),
    'rewards_available',(select count(*) from loyalty_rewards where not is_test and status::text='available'),'products',(select count(*) from butcher_products),
    'catalogues',(select count(*) from butcher_catalogues),'orders_new',(select count(*) from website_orders where status='nouvelle'),'leads_new',(select count(*) from butcher_leads where status='new'),
    'maintenance_pending',(select count(*) from butcher_maintenance_requests where status in('pending','in_progress','information_needed')),
    'content_approval',(select count(*) from butcher_content_items where status='awaiting_approval'),
    'monthly_objectives',(select count(*) from butcher_monthly_objectives where date_trunc('month',month)=date_trunc('month',current_date)),
    'monthly_visits',(select coalesce(sum(coalesce(nullif(metrics->>'visits','')::numeric,0)),0) from butcher_analytics_monthly where section='website' and date_trunc('month',month)=date_trunc('month',current_date)),
    'emails',(select coalesce(jsonb_object_agg(p.id,u.email),'{}'::jsonb) from butcher_profiles p join auth.users u on u.id=p.id)
  );
end $$;
grant execute on function public.admin_butcher_overview() to authenticated;

notify pgrst,'reload schema';
