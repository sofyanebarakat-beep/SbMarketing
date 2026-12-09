-- The loyalty card sign-up page now also exists in Spanish, Italian and German.
alter table public.loyalty_access_leads drop constraint if exists loyalty_access_leads_language_check;
alter table public.loyalty_access_leads add constraint loyalty_access_leads_language_check
  check (language in ('fr', 'en', 'es', 'it', 'de'));
