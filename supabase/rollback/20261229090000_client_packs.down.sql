-- Undoes 20261229090000_client_packs.sql. The modules of each shop stay as they are; only the name of the pack is lost.
drop function if exists public.client_request_pack(text);
drop function if exists public.admin_set_client_pack(uuid, text);
alter table public.client_feature_access drop column if exists pack, drop column if exists pack_since;
notify pgrst, 'reload schema';
