-- Stamup packs: Stamp (free), Bloom (29,99 € HT / month), Grow (149,99 € HT / month).
-- The pack is the shop's offer; the switches of client_feature_access stay the real access rights, so every existing rule keeps
-- working and the Super Admin can still add a single module. Nothing changes for current shops: pack Stamp, same modules.
-- Prices are only displayed (docs/loyalty/assets/packs.js in the stamup repo): no payment is taken here.
-- Safe to run more than once. Undo: supabase/rollback/20261229090000_client_packs.down.sql

alter table public.client_feature_access add column if not exists pack text not null default 'stamp';
alter table public.client_feature_access add column if not exists pack_since timestamptz;
alter table public.client_feature_access drop constraint if exists client_feature_access_pack_check;
alter table public.client_feature_access add constraint client_feature_access_pack_check check (pack in ('stamp','bloom','grow'));

-- "Demander ce pack": a free request in the Super Admin's existing list. It changes no access and no price by itself.
create or replace function public.client_request_pack(p_pack text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_current text; v_open public.client_credit_requests; v_title text; v_text text;
begin
  if v_user is null then raise exception 'auth_required'; end if;
  if p_pack is null or p_pack not in ('stamp','bloom','grow') then raise exception 'invalid_pack'; end if;
  if not exists (select 1 from public.butcher_profiles where id = v_user)
     or exists (select 1 from public.client_staff_members where staff_user_id = v_user) then raise exception 'owner_required'; end if;
  v_current := coalesce((select pack from public.client_feature_access where client_id = v_user), 'stamp');
  if v_current = p_pack then return jsonb_build_object('ok', true, 'already_active', true); end if;
  perform pg_advisory_xact_lock(hashtextextended('pack_request:' || v_user::text, 0)); -- two clicks make one request
  v_title := 'Passer au pack ' || initcap(p_pack);
  v_text := 'Demande de changement de pack : ' || initcap(v_current) || ' → ' || initcap(p_pack) || '. Contacter le client avant toute facturation.';
  select * into v_open from public.client_credit_requests
  where client_id = v_user and title like 'Passer au pack %' and status in ('pending','in_progress','in_review') order by created_at desc limit 1;
  if v_open.id is null then
    insert into public.client_credit_requests (client_id, title, category, description, status, credits_cost, credits_charged, created_by)
    values (v_user, v_title, 'other', v_text, 'pending', 0, false, v_user) returning * into v_open;
    return jsonb_build_object('ok', true, 'already_requested', false, 'request_id', v_open.id);
  end if;
  -- The shop changed its mind: one open request, with its latest choice.
  if v_open.title <> v_title then
    update public.client_credit_requests set title = v_title, description = v_text, updated_at = now() where id = v_open.id;
  end if;
  return jsonb_build_object('ok', true, 'already_requested', v_open.title = v_title, 'request_id', v_open.id);
end $$;

-- The Super Admin gives a pack: its modules are switched on, those of a higher pack are switched off. "loyalty" and "credits" stay
-- as they are. Open pack requests are closed and the shop is told.
create or replace function public.admin_set_client_pack(p_client_id uuid, p_pack text)
returns public.client_feature_access language plpgsql security definer set search_path = public as $$
declare v_old text; v_row public.client_feature_access; v_bloom boolean := p_pack in ('bloom','grow'); v_grow boolean := p_pack = 'grow';
begin
  if not public.is_platform_admin() then raise exception 'Forbidden'; end if;
  if p_pack is null or p_pack not in ('stamp','bloom','grow') then raise exception 'invalid_pack'; end if;
  if not exists (select 1 from public.butcher_profiles where id = p_client_id) then raise exception 'client_not_found'; end if;
  insert into public.client_feature_access (client_id, credits) values (p_client_id, true) on conflict (client_id) do nothing;
  select pack into v_old from public.client_feature_access where client_id = p_client_id for update;
  update public.client_feature_access set pack = p_pack, pack_since = case when pack = p_pack then pack_since else now() end,
    analytics = v_bloom, google_reviews = v_bloom, team = v_bloom, support_chat = v_bloom,
    seo_geo = v_grow, social_media = v_grow, content_calendar = v_grow, ads = v_grow,
    updated_by = auth.uid(), updated_at = now()
  where client_id = p_client_id returning * into v_row;
  update public.client_credit_requests set status = case when title = 'Passer au pack ' || initcap(p_pack) then 'completed' else 'cancelled' end,
    updated_by = auth.uid(), updated_at = now()
  where client_id = p_client_id and title like 'Passer au pack %' and status in ('pending','in_progress','in_review');
  if v_old <> p_pack then
    insert into public.client_notifications (client_id, kind, title, body, route)
    values (p_client_id, 'pack', 'Votre pack est maintenant ' || initcap(p_pack), 'Retrouvez ce qu’il comprend dans Mon pack.', '#pack');
    insert into public.loyalty_audit_logs (establishment_id, actor_id, event_type, metadata)
    values (p_client_id, auth.uid(), 'pack_changed', jsonb_build_object('from', v_old, 'to', p_pack));
  end if;
  return v_row;
end $$;

revoke all on function public.client_request_pack(text), public.admin_set_client_pack(uuid, text) from public, anon;
grant execute on function public.client_request_pack(text), public.admin_set_client_pack(uuid, text) to authenticated;
notify pgrst, 'reload schema';
