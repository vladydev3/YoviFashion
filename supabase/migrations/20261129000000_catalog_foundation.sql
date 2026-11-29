create schema private;
revoke all on schema private from public, anon, authenticated;
create extension if not exists unaccent with schema extensions;

create table private.admin_account (
  user_id uuid primary key references auth.users (id),
  singleton boolean not null default true unique check (singleton)
);

create table private.site_state (
  singleton boolean primary key default true check (singleton),
  draft_revision bigint not null default 1 check (draft_revision >= 1)
);
insert into private.site_state default values;

create function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admin_account where user_id = (select auth.uid()));
$$;
revoke all on function private.is_admin() from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.is_admin() to authenticated;

create table public.business_settings (
  id smallint primary key check (id = 1),
  name text check (char_length(name) between 2 and 80),
  description text check (char_length(description) <= 2000),
  address text check (char_length(address) <= 250),
  locality text not null default 'Regla' check (locality = 'Regla'),
  city text not null default 'La Habana' check (city = 'La Habana'),
  country text not null default 'Cuba' check (country = 'Cuba'),
  whatsapp_number text check (whatsapp_number ~ '^[1-9][0-9]{7,14}$'),
  map_embed_url text,
  map_directions_url text,
  phone text,
  email text,
  instagram_url text,
  facebook_url text,
  tiktok_url text,
  opening_status text not null default 'closed_temporarily' check (opening_status in ('closed_temporarily', 'weekly_schedule')),
  schedule jsonb not null default '[null,null,null,null,null,null,null]',
  revision bigint not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories (id),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  slug text not null unique,
  position integer not null check (position >= 0),
  is_active boolean not null default true,
  revision bigint not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index categories_parent_id_idx on public.categories (parent_id);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  description text check (char_length(description) between 1 and 4000),
  gender text not null default 'unisex' check (gender in ('hombre', 'mujer', 'unisex')),
  price_cents integer check (price_cents between 1 and 99999999),
  slug text not null unique,
  variant_mode text not null default 'none' check (variant_mode in ('none', 'size', 'color', 'size_color')),
  ever_published boolean not null default false,
  revision bigint not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.product_categories (
  product_id uuid references public.products (id) on delete cascade,
  category_id uuid references public.categories (id),
  primary key (product_id, category_id)
);
create index product_categories_category_id_idx on public.product_categories (category_id);

alter table public.business_settings enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_categories enable row level security;

revoke all on public.business_settings, public.categories, public.products, public.product_categories from public, anon, authenticated;
grant select on public.business_settings, public.categories, public.products, public.product_categories to authenticated;

create policy admin_read_business on public.business_settings for select to authenticated using ((select private.is_admin()));
create policy admin_read_categories on public.categories for select to authenticated using ((select private.is_admin()));
create policy admin_read_products on public.products for select to authenticated using ((select private.is_admin()));
create policy admin_read_product_categories on public.product_categories for select to authenticated using ((select private.is_admin()));

create function public.admin_has_access()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_admin();
$$;
revoke all on function public.admin_has_access() from public, anon, authenticated;
grant execute on function public.admin_has_access() to authenticated;

create function public.admin_account_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select user_id from private.admin_account where singleton;
$$;
revoke all on function public.admin_account_id() from public, anon, authenticated;
grant execute on function public.admin_account_id() to service_role;

create function public.admin_install_account(p_user_id uuid)
returns void language sql security definer set search_path = '' as $$
  insert into private.admin_account (user_id) values (p_user_id)
  on conflict (user_id) do nothing;
$$;
revoke all on function public.admin_install_account(uuid) from public, anon, authenticated;
grant execute on function public.admin_install_account(uuid) to service_role;

create function public.admin_save_product(
  p_name text,
  p_description text,
  p_gender text,
  p_price_cents integer,
  p_category_ids uuid[],
  p_id uuid default null,
  p_expected_revision bigint default null
)
returns public.products language plpgsql security definer set search_path = '' as $$
declare
  product_id uuid := coalesce(p_id, gen_random_uuid());
  normalized_name text := regexp_replace(p_name, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  generated_slug text;
  saved public.products;
begin
  if not private.is_admin() then
    raise insufficient_privilege using message = 'FORBIDDEN';
  end if;

  if normalized_name is null or char_length(normalized_name) not between 2 and 120
    or char_length(p_description) > 4000
    or p_gender is null or p_gender not in ('hombre', 'mujer', 'unisex')
    or p_price_cents not between 1 and 99999999
    or p_category_ids is null or cardinality(p_category_ids) > 10
    or (select count(*) from public.categories where id = any(p_category_ids) and is_active) <> cardinality(p_category_ids)
    or (p_id is null) <> (p_expected_revision is null)
  then
    raise invalid_parameter_value using message = 'INVALID_INPUT';
  end if;

  generated_slug := coalesce(nullif(trim(both '-' from regexp_replace(lower(extensions.unaccent(normalized_name)), '[^a-z0-9]+', '-', 'g')), ''), 'producto')
    || '-' || product_id;

  if p_id is null then
    insert into public.products (id, name, description, gender, price_cents, slug)
    values (product_id, normalized_name, nullif(p_description, ''), p_gender, p_price_cents, generated_slug)
    returning * into saved;
  else
    update public.products as product
    set name = normalized_name,
        description = nullif(p_description, ''),
        gender = p_gender,
        price_cents = p_price_cents,
        slug = case when ever_published then product.slug else generated_slug end,
        revision = revision + 1,
        updated_at = now()
    where id = p_id and revision = p_expected_revision
    returning * into saved;
    if not found then
      raise exception using errcode = 'PT409', message = 'EDIT_CONFLICT';
    end if;
  end if;

  delete from public.product_categories as relation where relation.product_id = saved.id;
  insert into public.product_categories (product_id, category_id)
  select saved.id, unnest(p_category_ids);

  update private.site_state set draft_revision = draft_revision + 1 where singleton;
  return saved;
end;
$$;
revoke all on function public.admin_save_product(text, text, text, integer, uuid[], uuid, bigint) from public, anon, authenticated;
grant execute on function public.admin_save_product(text, text, text, integer, uuid[], uuid, bigint) to authenticated;

create function public.catalog_settings()
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'releaseId', null, 'serverTime', statement_timestamp(), 'setupMode', true,
    'settings', jsonb_build_object(
      'name', null, 'whatsappNumber', null,
      'locality', 'Regla', 'city', 'La Habana', 'country', 'Cuba',
      'openingStatus', 'closed_temporarily'
    )
  );
$$;
revoke all on function public.catalog_settings() from public, anon, authenticated;
grant execute on function public.catalog_settings() to anon, authenticated;
