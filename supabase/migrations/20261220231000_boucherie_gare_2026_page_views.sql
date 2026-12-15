-- Add the supplied monthly page-view totals to Boucherie de la Gare's
-- existing 2026 website analytics records.

do $$
declare
  v_client_id uuid;
  v_updated integer;
begin
  select id
    into v_client_id
    from public.butcher_profiles
   where lower(trim(business_name)) = lower('Boucherie de la Gare')
   limit 1;

  if v_client_id is null then
    raise exception 'Boucherie de la Gare profile was not found';
  end if;

  update public.client_analytics_entries as analytics
     set page_views = supplied.page_views,
         updated_at = now()
    from (values
      (date '2026-01-15', 406),
      (date '2026-02-15', 432),
      (date '2026-03-15', 350),
      (date '2026-04-15', 306),
      (date '2026-05-15', 374),
      (date '2026-06-15', 290),
      (date '2026-07-15', 424),
      (date '2026-08-15', 527),
      (date '2026-09-15', 729),
      (date '2026-10-15', 372),
      (date '2026-11-15', 236)
    ) as supplied(entry_date, page_views)
   where analytics.client_id = v_client_id
     and analytics.entry_date = supplied.entry_date;

  get diagnostics v_updated = row_count;
  if v_updated <> 11 then
    raise exception 'Expected to update 11 analytics records, updated %', v_updated;
  end if;
end
$$;
