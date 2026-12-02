-- Allow free-text admin e-mails ("send_custom") in the butcher e-mail log.
alter table public.butcher_email_log drop constraint if exists butcher_email_log_kind_check;
alter table public.butcher_email_log add constraint butcher_email_log_kind_check check (kind = any (array['welcome','access','report','content','custom']));
