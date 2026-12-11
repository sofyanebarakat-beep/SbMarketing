-- Card templates and short card links.
--  * Every loyalty card gets a short link with the shop's name: sbmarketing.fr/carte/<link_slug>.
--  * SB Marketing can save card designs as templates, for one shop or for every shop.
--  * Shops can apply a template from their dashboard (colours, font, corners, stamps).

-- 1. Short links --------------------------------------------------------------------------------
alter table public.loyalty_programs add column if not exists link_slug text;

create or replace function public._loyalty_link_slug(p_base text, p_program_id uuid)
returns text language plpgsql stable set search_path = public as $$
declare v_base text := left(coalesce(nullif(public.butcher_slugify(p_base), ''), 'carte'), 50); v_slug text := v_base; i integer := 2;
begin
  while exists (select 1 from public.loyalty_programs where link_slug = v_slug and id is distinct from p_program_id) loop
    v_slug := v_base || '-' || i; i := i + 1;
  end loop;
  return v_slug;
end $$;

do $$
declare r record;
begin
  for r in select p.id, coalesce(b.slug, b.business_name) as base from public.loyalty_programs p
           join public.butcher_profiles b on b.id = p.establishment_id where p.link_slug is null order by p.created_at loop
    update public.loyalty_programs set link_slug = public._loyalty_link_slug(r.base, r.id) where id = r.id;
  end loop;
end $$;
create unique index if not exists loyalty_programs_link_slug_key on public.loyalty_programs (link_slug);

create or replace function public._loyalty_set_link_slug()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.link_slug is null then
    new.link_slug := public._loyalty_link_slug((select coalesce(slug, business_name) from public.butcher_profiles where id = new.establishment_id), new.id);
  end if;
  return new;
end $$;
drop trigger if exists loyalty_programs_link_slug on public.loyalty_programs;
create trigger loyalty_programs_link_slug before insert on public.loyalty_programs for each row execute function public._loyalty_set_link_slug();

-- The card page turns /carte/<slug> into the card's token.
create or replace function public.public_loyalty_resolve(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('public_token', public_token) from public.loyalty_programs
  where link_slug = lower(trim(p_slug)) and status in ('active', 'suspended')
$$;
grant execute on function public.public_loyalty_resolve(text) to anon, authenticated;

-- 2. Templates ----------------------------------------------------------------------------------
create table if not exists public.loyalty_card_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 40),
  establishment_id uuid references public.butcher_profiles(id) on delete cascade, -- null = every shop
  primary_color text check (primary_color is null or primary_color ~ '^#[0-9a-fA-F]{6}$'),
  design jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.loyalty_card_templates enable row level security;
drop policy if exists "Shops read their templates" on public.loyalty_card_templates;
create policy "Shops read their templates" on public.loyalty_card_templates for select to authenticated
  using (establishment_id is null or establishment_id = (select auth.uid()) or public.is_platform_admin());
grant select on public.loyalty_card_templates to authenticated;

create or replace function public.admin_save_card_template(p_name text, p_establishment_id uuid, p_primary_color text, p_design jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.loyalty_card_templates (name, establishment_id, primary_color, design)
  values (left(trim(p_name), 40), p_establishment_id, nullif(trim(coalesce(p_primary_color, '')), ''), public._loyalty_clean_design(p_design) - 'tagline' - 'template')
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;
grant execute on function public.admin_save_card_template(text, uuid, text, jsonb) to authenticated;

create or replace function public.admin_delete_card_template(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.loyalty_card_templates where id = p_id;
end $$;
grant execute on function public.admin_delete_card_template(uuid) to authenticated;

-- 3. The design remembers its template; shops may set the template styles. ----------------------
do $$
declare v_def text := pg_get_functiondef('public._loyalty_clean_design(jsonb)'::regprocedure); v_new text;
begin
  v_new := replace(v_def, $q$or (k = 'tagline'$q$, $q$or (k = 'template' and jsonb_typeof(v) = 'string' and v #>> '{}' ~ '^[a-z0-9_-]{1,40}$')
     or (k = 'tagline'$q$);
  if v_new = v_def then raise exception '_loyalty_clean_design tagline clause not found'; end if;
  execute v_new;

  v_def := pg_get_functiondef('public.merchant_save_loyalty_card(text, integer, public.loyalty_reward_type, numeric, text, text, text, text, jsonb, jsonb, boolean)'::regprocedure);
  v_new := replace(v_def, $q$where k in ('stamp_icon', 'reward_icon', 'accent_color', 'background', 'gradient_to');$q$,
    $q$where k in ('stamp_icon', 'reward_icon', 'accent_color', 'background', 'gradient_to', 'text_color', 'font', 'corner', 'stamp_shape', 'empty_style', 'template');$q$);
  v_new := replace(v_new, $q$- 'stamp_icon' - 'reward_icon' - 'accent_color' - 'background' - 'gradient_to') || v_design)$q$,
    $q$- 'stamp_icon' - 'reward_icon' - 'accent_color' - 'background' - 'gradient_to' - 'text_color' - 'font' - 'corner' - 'stamp_shape' - 'empty_style' - 'template') || v_design)$q$);
  if v_new = v_def or v_new not like '%''template'') || v_design)%' then raise exception 'merchant_save_loyalty_card design keys not found'; end if;
  execute v_new;
end $$;
