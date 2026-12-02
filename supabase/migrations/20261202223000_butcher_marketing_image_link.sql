alter table public.butcher_marketing_settings
  add column if not exists footer_image_link text not null
  default 'https://butcher.sbmarketing.fr/auth/?mode=register';

update public.butcher_marketing_settings
set footer_image_link = 'https://butcher.sbmarketing.fr/auth/?mode=register'
where key = 'loyalty_launch' and btrim(footer_image_link) = '';

notify pgrst, 'reload schema';
