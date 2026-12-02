create or replace view private.publication_products as
select product.id, product.name, product.slug, product.revision, product.ever_published, runtime.is_hidden,
  to_jsonb(array_remove(array[
    case when product.price_cents is null then 'price' end,
    case when jsonb_array_length(categories.items) not between 1 and 10 then 'categories' end,
    case when jsonb_array_length(images.items) not between 1 and 3 or not images.valid then 'images' end,
    case when jsonb_array_length(variants.items) not between 1 and 100
      or (product.variant_mode = 'none' and jsonb_array_length(variants.items) <> 1)
      or not variants.valid then 'variants' end
  ], null)) as issues,
  jsonb_build_object(
    'id', product.id, 'slug', product.slug, 'name', product.name, 'description', product.description,
    'gender', product.gender, 'priceCents', product.price_cents, 'variantMode', product.variant_mode,
    'categoryIds', categories.items, 'images', images.items, 'variants', variants.items
  ) as payload
from public.products product
join private.product_runtime runtime on runtime.product_id = product.id
cross join lateral (
  select coalesce(jsonb_agg(category.id order by category.id), '[]') as items
  from public.product_categories link join public.categories category on category.id = link.category_id
  where link.product_id = product.id and category.is_active
) categories
cross join lateral (
  select coalesce(jsonb_agg(jsonb_build_object(
    'detailPath', image.detail_path, 'thumbPath', image.thumb_path,
    'detailWidth', image.detail_width, 'detailHeight', image.detail_height,
    'thumbWidth', image.thumb_width, 'thumbHeight', image.thumb_height
  ) order by image.position), '[]') as items,
    coalesce(bool_and(detail.id is not null and thumb.id is not null
      and detail.metadata->>'mimetype' is not distinct from 'image/webp'
      and thumb.metadata->>'mimetype' is not distinct from 'image/webp'
      and detail.metadata->>'size' is not distinct from image.detail_bytes::text
      and thumb.metadata->>'size' is not distinct from image.thumb_bytes::text), true) as valid
  from public.product_images image
  left join storage.objects detail on detail.bucket_id = 'product-images' and detail.name = image.detail_path
  left join storage.objects thumb on thumb.bucket_id = 'product-images' and thumb.name = image.thumb_path
  where image.product_id = product.id
) images
cross join lateral (
  select coalesce(jsonb_agg(jsonb_build_object('id', variant.id, 'size', variant.size, 'color', variant.color,
    'available', stock.is_available) order by variant.position, variant.id), '[]') as items,
    coalesce(bool_and(stock.variant_id is not null
      and (variant.size is not null) = (product.variant_mode in ('size','size_color'))
      and (variant.color is not null) = (product.variant_mode in ('color','size_color'))), true) as valid
  from public.variants variant left join private.variant_runtime stock on stock.variant_id = variant.id
  where variant.product_id = product.id and not variant.is_retired
) variants;

create or replace function public.admin_save_category(
  p_name text, p_parent_id uuid, p_position integer, p_is_active boolean,
  p_id uuid default null, p_expected_revision bigint default null
)
returns public.categories language plpgsql security definer set search_path = '' as $$
declare
  normalized_name text := regexp_replace(p_name, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  saved_category_id uuid := coalesce(p_id, gen_random_uuid());
  current_category public.categories;
  saved public.categories;
begin
  if not private.is_admin() then raise insufficient_privilege using message = 'FORBIDDEN'; end if;
  lock table public.categories in share row exclusive mode;
  if p_id is not null then
    select * into current_category from public.categories where id = p_id;
    if not found or current_category.revision is distinct from p_expected_revision then
      raise exception using errcode = 'PT409', message = 'EDIT_CONFLICT';
    end if;
  end if;

  if normalized_name is null or char_length(normalized_name) not between 2 and 60
    or p_position is null or p_position < 0 or p_is_active is null or (p_id is null and p_expected_revision is not null)
  then
    raise invalid_parameter_value using message = 'INVALID_CATEGORY';
  end if;
  if p_parent_id is not null and (p_parent_id = saved_category_id or not exists (
      select 1 from public.categories where id = p_parent_id and is_active and parent_id is null
    )) and not (
      p_id is not null and not p_is_active and p_parent_id is not distinct from current_category.parent_id
    )
  then
    raise invalid_parameter_value using message = 'INVALID_PARENT';
  end if;
  if exists (
    select 1 from public.categories
    where id <> saved_category_id and parent_id is not distinct from p_parent_id
      and lower(extensions.unaccent(normalize(name, NFKC))) = lower(extensions.unaccent(normalize(normalized_name, NFKC)))
  ) then
    raise invalid_parameter_value using message = 'DUPLICATE_CATEGORY';
  end if;
  if exists (
    select 1 from public.categories where parent_id = saved_category_id and (p_parent_id is not null or (not p_is_active and is_active))
  ) then
    raise invalid_parameter_value using message = 'CATEGORY_HAS_CHILDREN';
  end if;

  if current_category.is_active and not p_is_active and exists (
    select 1
    from public.product_categories link
    join public.products product on product.id = link.product_id
    join private.product_runtime runtime on runtime.product_id = product.id
    where link.category_id = saved_category_id and not runtime.is_hidden
      and (product.ever_published or (
        product.price_cents is not null
        and exists (select 1 from public.variants where product_id = product.id and not is_retired)
        and exists (select 1 from public.product_images where product_id = product.id)
      ))
      and not exists (
        select 1 from public.product_categories other
        join public.categories category on category.id = other.category_id
        where other.product_id = product.id and category.id <> saved_category_id and category.is_active
      )
  ) then
    raise invalid_parameter_value using message = 'CATEGORY_IN_USE';
  end if;

  if p_id is null then
    insert into public.categories(id, name, parent_id, position, is_active, slug)
    values (saved_category_id, normalized_name, p_parent_id, p_position, p_is_active,
      coalesce(nullif(trim(both '-' from regexp_replace(lower(extensions.unaccent(normalized_name)), '[^a-z0-9]+', '-', 'g')), ''), 'categoria')
      || '-' || saved_category_id)
    returning * into saved;
  else
    update public.categories set name = normalized_name, parent_id = p_parent_id, position = p_position,
      is_active = p_is_active, revision = revision + 1, updated_at = now()
    where id = p_id returning * into saved;
  end if;
  update private.site_state set draft_revision = draft_revision + 1 where singleton;
  return saved;
end;
$$;

update private.site_state set draft_revision = draft_revision + 1 where singleton;
