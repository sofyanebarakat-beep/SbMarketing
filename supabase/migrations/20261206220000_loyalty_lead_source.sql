-- Where each access request came from: page section/trade, or ad campaign (utm).
alter table public.loyalty_access_leads add column if not exists source text check (char_length(source) <= 200);
notify pgrst, 'reload schema';
