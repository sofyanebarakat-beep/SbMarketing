-- Live dashboards: changes are pushed to signed-in shops and admins. Row level security still applies,
-- so a shop only receives its own rows. Safe to run more than once.
do $$
declare t text;
begin
  foreach t in array array['loyalty_visits','loyalty_memberships','loyalty_rewards','loyalty_programs','loyalty_card_design_requests','loyalty_audit_logs'] loop
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- A shop also sees repeat scans refused by the one-visit-a-day rule (no other audit entry).
drop policy if exists "Owners read repeat scans" on public.loyalty_audit_logs;
create policy "Owners read repeat scans" on public.loyalty_audit_logs for select to authenticated
  using (establishment_id = (select auth.uid()) and event_type = 'duplicate_scan_blocked');

notify pgrst, 'reload schema';
