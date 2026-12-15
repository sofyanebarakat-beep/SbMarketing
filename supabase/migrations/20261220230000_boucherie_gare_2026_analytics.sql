-- Import the supplied 2026 website analytics for Boucherie de la Gare.
-- Instagram is stored in the social source column. The difference between
-- visitors and attributed sources is retained as non-attributed traffic.

do $$
declare
  v_client_id uuid;
begin
  select id
    into v_client_id
    from public.butcher_profiles
   where lower(trim(business_name)) = lower('Boucherie de la Gare')
   limit 1;

  if v_client_id is null then
    raise exception 'Boucherie de la Gare profile was not found';
  end if;

  insert into public.client_analytics_entries (
    client_id,
    entry_date,
    visitors,
    page_views,
    calls,
    directions,
    leads,
    source_google,
    source_social,
    source_direct,
    notes,
    updated_at
  )
  values
    (v_client_id, date '2026-01-15', 307, 0, 0, 0, 0,  72, 10, 216, 'Données mensuelles fournies · Instagram : 10 · Autres / non attribué : 9', now()),
    (v_client_id, date '2026-02-15', 311, 0, 0, 0, 0,  98, 11, 194, 'Données mensuelles fournies · Instagram : 11 · Autres / non attribué : 8', now()),
    (v_client_id, date '2026-03-15', 244, 0, 0, 0, 0,  91, 18, 129, 'Données mensuelles fournies · Instagram : 18 · Autres / non attribué : 6', now()),
    (v_client_id, date '2026-04-15', 236, 0, 0, 0, 0,  93,  9, 123, 'Données mensuelles fournies · Instagram : 9 · Autres / non attribué : 11', now()),
    (v_client_id, date '2026-05-15', 285, 0, 0, 0, 0,  85, 13, 176, 'Données mensuelles fournies · Instagram : 13 · Autres / non attribué : 11', now()),
    (v_client_id, date '2026-06-15', 244, 0, 0, 0, 0,  77, 10, 145, 'Données mensuelles fournies · Instagram : 10 · Autres / non attribué : 12', now()),
    (v_client_id, date '2026-07-15', 328, 0, 0, 0, 0, 166, 14, 137, 'Données mensuelles fournies · Instagram : 14 · Autres / non attribué : 11', now()),
    (v_client_id, date '2026-08-15', 415, 0, 0, 0, 0,  68, 13, 328, 'Données mensuelles fournies · Instagram : 13 · Autres / non attribué : 6', now()),
    (v_client_id, date '2026-09-15', 511, 0, 0, 0, 0,  68,  6, 427, 'Données mensuelles fournies · Instagram : 6 · Autres / non attribué : 10', now()),
    (v_client_id, date '2026-10-15', 266, 0, 0, 0, 0,  64, 13, 171, 'Données mensuelles fournies · Instagram : 13 · Autres / non attribué : 18', now()),
    (v_client_id, date '2026-11-15', 195, 0, 0, 0, 0,  60,  1,  92, 'Données mensuelles fournies · Instagram : 1 · Autres / non attribué : 42', now())
  on conflict (client_id, entry_date) do update set
    visitors = excluded.visitors,
    source_google = excluded.source_google,
    source_social = excluded.source_social,
    source_direct = excluded.source_direct,
    notes = excluded.notes,
    updated_at = excluded.updated_at;
end
$$;
