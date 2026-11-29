create table public.variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  size text check (char_length(size) between 1 and 20),
  color text check (char_length(color) between 1 and 40),
  position integer not null check (position between 0 and 99),
  is_retired boolean not null default false,
  revision bigint not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index variants_combination_idx on public.variants
  (product_id, lower(size), lower(color)) nulls not distinct;

create table private.product_runtime (
  product_id uuid primary key references public.products(id) on delete cascade,
  is_hidden boolean not null default false,
  revision bigint not null default 1 check (revision >= 1),
  updated_at timestamptz not null default now()
);
create table private.variant_runtime (
  variant_id uuid primary key references public.variants(id) on delete cascade,
  is_available boolean not null default false,
  revision bigint not null default 1 check (revision >= 1),
  updated_at timestamptz not null default now()
);

create table public.product_images (
  id uuid primary key,
  product_id uuid not null references public.products(id) on delete cascade,
  position integer not null check (position between 0 and 2),
  detail_path text not null unique,
  thumb_path text not null unique,
  detail_width integer not null check (detail_width between 1 and 1280),
  detail_height integer not null check (detail_height between 1 and 1280),
  detail_bytes integer not null check (detail_bytes between 1 and 307200),
  thumb_width integer not null check (thumb_width between 1 and 480),
  thumb_height integer not null check (thumb_height between 1 and 480),
  thumb_bytes integer not null check (thumb_bytes between 1 and 65536),
  unique(product_id, position)
);

alter table public.variants enable row level security;
alter table public.product_images enable row level security;
revoke all on public.variants, public.product_images from public, anon, authenticated;
grant select on public.variants, public.product_images to authenticated;
create policy admin_read_variants on public.variants for select to authenticated using ((select private.is_admin()));
create policy admin_read_product_images on public.product_images for select to authenticated using ((select private.is_admin()));

insert into private.product_runtime (product_id) select id from public.products;
insert into public.variants (product_id, position) select id, 0 from public.products where variant_mode = 'none';
insert into private.variant_runtime (variant_id) select id from public.variants;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 307200, array['image/webp']);

create policy admin_list_product_images on storage.objects for select to authenticated
  using (bucket_id = 'product-images' and (select private.is_admin()));
create policy admin_upload_product_images on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-images' and (select private.is_admin())
    and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}/(detail|thumb)\.webp$'
  );
create policy admin_remove_unreferenced_product_images on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-images' and (select private.is_admin())
    and not exists (
      select 1 from public.product_images as image
      where storage.objects.name in (image.detail_path, image.thumb_path)
    )
  );

create function private.normalize_variant(p_value text)
returns text language sql immutable strict set search_path = '' as $$
  select nullif(btrim(regexp_replace(normalize(p_value, NFKC), '[[:space:]]+', ' ', 'g')), '');
$$;
revoke all on function private.normalize_variant(text) from public, anon, authenticated;

alter function public.admin_save_product(text, text, text, integer, uuid[], uuid, bigint) set schema private;
revoke all on function private.admin_save_product(text, text, text, integer, uuid[], uuid, bigint) from public, anon, authenticated;

create function public.admin_save_product(
  p_name text,
  p_description text,
  p_gender text,
  p_price_cents integer,
  p_category_ids uuid[],
  p_id uuid default null,
  p_expected_revision bigint default null,
  p_variant_mode text default null,
  p_variants jsonb default null,
  p_images jsonb default null
)
returns public.products language plpgsql security definer set search_path = '' as $$
declare
  saved public.products;
  draft_variants jsonb := p_variants;
  candidate record;
  object_prefix text;
begin
  if not private.is_admin() then
    raise insufficient_privilege using message = 'FORBIDDEN';
  end if;

  lock table public.categories in share mode;
  saved := private.admin_save_product(p_name, p_description, p_gender, p_price_cents, p_category_ids, p_id, p_expected_revision);
  insert into private.product_runtime (product_id) values (saved.id) on conflict do nothing;

  if p_id is null and p_variant_mode is null and p_variants is null then
    p_variant_mode := 'none';
    draft_variants := '[{"size":null,"color":null}]';
  end if;
  if p_variant_mode is not null or draft_variants is not null then
    if p_variant_mode is null or p_variant_mode not in ('none','size','color','size_color')
      or jsonb_typeof(draft_variants) is distinct from 'array'
    then
      raise invalid_parameter_value using message = 'INVALID_VARIANTS';
    end if;
    if jsonb_array_length(draft_variants) > 100 or (p_variant_mode = 'none' and jsonb_array_length(draft_variants) <> 1)
      or exists (
        select 1 from jsonb_array_elements(draft_variants) value
        where jsonb_typeof(value) <> 'object'
          or coalesce(jsonb_typeof(value->'size'), 'null') not in ('string', 'null')
          or coalesce(jsonb_typeof(value->'color'), 'null') not in ('string', 'null')
          or (private.normalize_variant(value->>'size') is not null) <> (p_variant_mode in ('size','size_color'))
          or (private.normalize_variant(value->>'color') is not null) <> (p_variant_mode in ('color','size_color'))
          or char_length(private.normalize_variant(value->>'size')) > 20
          or char_length(private.normalize_variant(value->>'color')) > 40
      ) or exists (
        select 1 from jsonb_array_elements(draft_variants) value
        group by lower(private.normalize_variant(value->>'size')), lower(private.normalize_variant(value->>'color'))
        having count(*) > 1
      )
    then
      raise invalid_parameter_value using message = 'INVALID_VARIANTS';
    end if;

    update public.variants set is_retired = true, revision = revision + 1, updated_at = now()
    where product_id = saved.id and not is_retired and not exists (
      select 1 from jsonb_array_elements(draft_variants) value
      where lower(public.variants.size) is not distinct from lower(private.normalize_variant(value->>'size'))
        and lower(public.variants.color) is not distinct from lower(private.normalize_variant(value->>'color'))
    );

    with changed as (
      insert into public.variants (product_id, size, color, position)
      select saved.id, private.normalize_variant(value->>'size'), private.normalize_variant(value->>'color'), (ordinality - 1)::integer
      from jsonb_array_elements(draft_variants) with ordinality
      on conflict (product_id, lower(size), lower(color)) do update
        set is_retired = false, position = excluded.position, revision = public.variants.revision + 1, updated_at = now()
        where public.variants.is_retired or public.variants.position <> excluded.position
      returning id
    )
    insert into private.variant_runtime(variant_id) select id from changed on conflict do nothing;

    update public.products set variant_mode = p_variant_mode where id = saved.id returning * into saved;
  end if;

  if p_images is not null then
    if jsonb_typeof(p_images) <> 'array' then
      raise invalid_parameter_value using message = 'INVALID_IMAGES';
    end if;
    if jsonb_array_length(p_images) > 3 or exists (
      select 1 from jsonb_array_elements(p_images) value where jsonb_typeof(value) <> 'object'
    ) then
      raise invalid_parameter_value using message = 'INVALID_IMAGES';
    end if;
    delete from public.product_images where product_id = saved.id;
    for candidate in
      select * from rows from (jsonb_to_recordset(p_images) as (
        id uuid, detail_width integer, detail_height integer, detail_bytes integer,
        thumb_width integer, thumb_height integer, thumb_bytes integer
      )) with ordinality
    loop
      object_prefix := saved.id || '/' || candidate.id || '/';
      if not exists (
        select 1 from storage.objects
        where bucket_id = 'product-images' and name = object_prefix || 'detail.webp'
          and metadata->>'mimetype' = 'image/webp' and metadata->>'size' = candidate.detail_bytes::text
      ) or not exists (
        select 1 from storage.objects
        where bucket_id = 'product-images' and name = object_prefix || 'thumb.webp'
          and metadata->>'mimetype' = 'image/webp' and metadata->>'size' = candidate.thumb_bytes::text
      ) then
        raise invalid_parameter_value using message = 'INVALID_IMAGES';
      end if;
      insert into public.product_images (
        id, product_id, position, detail_path, thumb_path, detail_width, detail_height, detail_bytes, thumb_width, thumb_height, thumb_bytes
      ) values (
        candidate.id, saved.id, candidate.ordinality - 1, object_prefix || 'detail.webp', object_prefix || 'thumb.webp',
        candidate.detail_width, candidate.detail_height, candidate.detail_bytes,
        candidate.thumb_width, candidate.thumb_height, candidate.thumb_bytes
      );
    end loop;
  end if;
  return saved;
end;
$$;
revoke all on function public.admin_save_product(text, text, text, integer, uuid[], uuid, bigint, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.admin_save_product(text, text, text, integer, uuid[], uuid, bigint, text, jsonb, jsonb) to authenticated;

create function public.admin_product_operations(p_product_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise insufficient_privilege using message = 'FORBIDDEN'; end if;
  return (
    select jsonb_build_object('hidden', runtime.is_hidden, 'revision', runtime.revision, 'variants', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', variant.id, 'size', variant.size, 'color', variant.color, 'position', variant.position,
        'retired', variant.is_retired, 'available', stock.is_available, 'revision', stock.revision
      ) order by variant.is_retired, variant.position, variant.id), '[]'::jsonb)
      from public.variants variant join private.variant_runtime stock on stock.variant_id = variant.id
      where variant.product_id = runtime.product_id
    ))
    from private.product_runtime runtime where runtime.product_id = p_product_id
  );
end;
$$;
revoke all on function public.admin_product_operations(uuid) from public, anon, authenticated;
grant execute on function public.admin_product_operations(uuid) to authenticated;

create function public.admin_set_variant_availability(p_variant_id uuid, p_available boolean, p_expected_revision bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  saved_revision bigint;
begin
  if not private.is_admin() then raise insufficient_privilege using message = 'FORBIDDEN'; end if;
  update private.variant_runtime set is_available = p_available, revision = revision + 1, updated_at = now()
  where variant_id = p_variant_id and revision = p_expected_revision returning revision into saved_revision;
  if not found then raise exception using errcode = 'PT409', message = 'EDIT_CONFLICT'; end if;
  return saved_revision;
end;
$$;
revoke all on function public.admin_set_variant_availability(uuid, boolean, bigint) from public, anon, authenticated;
grant execute on function public.admin_set_variant_availability(uuid, boolean, bigint) to authenticated;

create function public.admin_set_product_hidden(p_product_id uuid, p_hidden boolean, p_expected_revision bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  saved_revision bigint;
begin
  if not private.is_admin() then raise insufficient_privilege using message = 'FORBIDDEN'; end if;
  update private.product_runtime set is_hidden = p_hidden, revision = revision + 1, updated_at = now()
  where product_id = p_product_id and revision = p_expected_revision returning revision into saved_revision;
  if not found then raise exception using errcode = 'PT409', message = 'EDIT_CONFLICT'; end if;
  return saved_revision;
end;
$$;
revoke all on function public.admin_set_product_hidden(uuid, boolean, bigint) from public, anon, authenticated;
grant execute on function public.admin_set_product_hidden(uuid, boolean, bigint) to authenticated;

create function public.admin_delete_draft(p_product_id uuid, p_expected_revision bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  draft public.products;
begin
  if not private.is_admin() then raise insufficient_privilege using message = 'FORBIDDEN'; end if;
  select * into draft from public.products where id = p_product_id for update;
  if not found or draft.revision is distinct from p_expected_revision then
    raise exception using errcode = 'PT409', message = 'EDIT_CONFLICT';
  end if;
  if draft.ever_published then raise invalid_parameter_value using message = 'PUBLISHED_PRODUCT'; end if;
  delete from public.products where id = draft.id;
  update private.site_state set draft_revision = draft_revision + 1 where singleton;
end;
$$;
revoke all on function public.admin_delete_draft(uuid, bigint) from public, anon, authenticated;
grant execute on function public.admin_delete_draft(uuid, bigint) to authenticated;

create function public.admin_list_products(p_search text, p_page integer, p_hidden boolean default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  total bigint;
  page integer;
  items jsonb;
begin
  if not private.is_admin() then raise insufficient_privilege using message = 'FORBIDDEN'; end if;
  if p_page is null or p_page < 1 or char_length(p_search) > 100 then
    raise invalid_parameter_value using message = 'INVALID_INPUT';
  end if;
  select count(*) into total from public.products product
  join private.product_runtime runtime on runtime.product_id = product.id
  where (p_hidden is null or runtime.is_hidden = p_hidden)
    and strpos(lower(product.name), lower(coalesce(p_search, ''))) > 0;
  page := least(p_page, greatest(1, (total + 23) / 24));

  select coalesce(jsonb_agg(to_jsonb(item) order by item.name, item.id), '[]'::jsonb) into items
  from (
    select product.id, product.name, product.price_cents, product.ever_published, runtime.is_hidden, runtime.revision,
      (select thumb_path from public.product_images where product_id = product.id and position = 0) as thumb_path,
      (select count(*) from public.variants variant join private.variant_runtime stock on stock.variant_id = variant.id
       where variant.product_id = product.id and not variant.is_retired and stock.is_available) as available
    from public.products product
    join private.product_runtime runtime on runtime.product_id = product.id
    where (p_hidden is null or runtime.is_hidden = p_hidden)
      and strpos(lower(product.name), lower(coalesce(p_search, ''))) > 0
    order by product.name, product.id
    limit 24 offset (page - 1)::bigint * 24
  ) item;
  return jsonb_build_object('total', total, 'page', page, 'items', items);
end;
$$;
revoke all on function public.admin_list_products(text, integer, boolean) from public, anon, authenticated;
grant execute on function public.admin_list_products(text, integer, boolean) to authenticated;
