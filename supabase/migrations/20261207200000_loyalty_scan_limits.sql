-- Daily scan limit for each customer (set per shop by the platform admin) and customer blocking.
-- One visit a day is still the most that can be counted. Safe to run more than once.
alter table public.loyalty_programs add column if not exists max_scans_per_day integer not null default 3
  check (max_scans_per_day between 1 and 20);
create index if not exists loyalty_audit_logs_scans_idx on public.loyalty_audit_logs(entity_reference,event_type)
  where event_type in ('duplicate_scan_blocked','scan_limit_reached');

create or replace function public._loyalty_record_visit(p_program_id uuid, p_membership_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_program public.loyalty_programs; v_member public.loyalty_memberships; v_version public.loyalty_program_versions;
  v_date date := (now() at time zone 'Europe/Paris')::date; v_status public.loyalty_visit_status;
  v_visit uuid; v_reward uuid; v_balance integer; v_unlocked boolean := false; v_scans integer;
begin
  select * into v_program from public.loyalty_programs where id=p_program_id;
  select * into v_member from public.loyalty_memberships where id=p_membership_id for update;
  if v_member.status <> 'active' then return jsonb_build_object('result','membership_inactive'); end if;
  v_status := case when v_program.validation_mode='automatic' then 'approved' else 'pending' end;
  begin
    insert into public.loyalty_visits(establishment_id,customer_id,membership_id,local_visit_date,validation_method,status,approved_at)
    values(v_member.establishment_id,v_member.customer_id,v_member.id,v_date,v_program.validation_mode,v_status,case when v_status='approved' then now() end)
    returning id into v_visit;
  exception when unique_violation then
    -- Today's scans: the counted visit, the repeats already recorded, and this one.
    select count(*)+2 into v_scans from public.loyalty_audit_logs where entity_reference=v_member.id::text
      and event_type='duplicate_scan_blocked' and metadata->>'local_visit_date'=v_date::text;
    if v_scans > v_program.max_scans_per_day then
      -- Reported once a day, then ignored.
      if not exists(select 1 from public.loyalty_audit_logs where entity_reference=v_member.id::text
          and event_type='scan_limit_reached' and metadata->>'local_visit_date'=v_date::text) then
        insert into public.loyalty_audit_logs(establishment_id,event_type,entity_reference,metadata)
        values(v_member.establishment_id,'scan_limit_reached',v_member.id::text,jsonb_build_object('local_visit_date',v_date,'limit',v_program.max_scans_per_day));
      end if;
      return jsonb_build_object('result','scan_limit','duplicate_blocked',true);
    end if;
    insert into public.loyalty_audit_logs(establishment_id,event_type,entity_reference,metadata)
    values(v_member.establishment_id,'duplicate_scan_blocked',v_member.id::text,jsonb_build_object('local_visit_date',v_date,'blocked_at',now()));
    return jsonb_build_object('result','already_today','duplicate_blocked',true);
  end;
  if v_status='approved' then
    update public.loyalty_memberships set points_balance=points_balance+1,last_visit_at=now() where id=v_member.id returning points_balance into v_balance;
    insert into public.loyalty_point_transactions(membership_id,visit_id,points_delta,transaction_type) values(v_member.id,v_visit,1,'visit');
    select * into v_version from public.loyalty_program_versions where program_id=v_program.id order by version_number desc limit 1;
    if v_balance >= v_version.points_required then
      insert into public.loyalty_rewards(membership_id,program_version_id,reward_snapshot)
      values(v_member.id,v_version.id,jsonb_build_object('description',v_version.reward_description,'type',v_version.reward_type,'value',v_version.reward_value)) returning id into v_reward;
      update public.loyalty_memberships set points_balance=points_balance-v_version.points_required where id=v_member.id;
      insert into public.loyalty_point_transactions(membership_id,reward_id,points_delta,transaction_type) values(v_member.id,v_reward,-v_version.points_required,'reward_unlock');
      v_unlocked := true;
    end if;
  end if;
  return jsonb_build_object('result',v_status,'reward_unlocked',v_unlocked,'duplicate_blocked',false);
end $$;
revoke all on function public._loyalty_record_visit(uuid,uuid) from public,anon,authenticated;

create or replace function public.admin_set_scan_limit(p_program_id uuid, p_max integer)
returns integer language plpgsql security definer set search_path = public as $$
declare v_shop uuid;
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_max is null or p_max not between 1 and 20 then raise exception 'invalid_scan_limit'; end if;
  update public.loyalty_programs set max_scans_per_day=p_max,updated_at=now() where id=p_program_id returning establishment_id into v_shop;
  if v_shop is null then raise exception 'programme_not_found'; end if;
  insert into public.loyalty_audit_logs(establishment_id,actor_id,event_type,entity_reference,metadata)
  values(v_shop,auth.uid(),'admin_scan_limit_updated',p_program_id::text,jsonb_build_object('max',p_max));
  return p_max;
end $$;

-- A blocked customer keeps their points but can no longer add a visit.
create or replace function public.admin_block_loyalty_member(p_membership_id uuid, p_blocked boolean)
returns text language plpgsql security definer set search_path = public as $$
declare v_member public.loyalty_memberships;
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.loyalty_memberships set status=case when p_blocked then 'suspended' else 'active' end
    where id=p_membership_id and status<>'deleted' returning * into v_member;
  if v_member.id is null then raise exception 'member_not_found'; end if;
  insert into public.loyalty_audit_logs(establishment_id,actor_id,event_type,entity_reference,metadata)
  values(v_member.establishment_id,auth.uid(),case when p_blocked then 'member_blocked' else 'member_unblocked' end,v_member.id::text,'{}'::jsonb);
  return v_member.status;
end $$;
revoke all on function public.admin_set_scan_limit(uuid,integer) from public,anon;
revoke all on function public.admin_block_loyalty_member(uuid,boolean) from public,anon;
grant execute on function public.admin_set_scan_limit(uuid,integer) to authenticated;
grant execute on function public.admin_block_loyalty_member(uuid,boolean) to authenticated;
notify pgrst, 'reload schema';
