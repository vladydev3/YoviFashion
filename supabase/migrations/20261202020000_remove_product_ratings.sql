create or replace function public.catalog_list(
  p_search text default '', p_categories text[] default '{}', p_sizes text[] default '{}',
  p_genders text[] default '{}', p_min integer default null, p_max integer default null,
  p_order text default 'precio-asc', p_page integer default 1
)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if p_search is null or char_length(p_search) > 100 or p_page is null or p_page < 1
    or p_order is null or p_order not in ('precio-asc', 'precio-desc')
    or p_min not between 1 and 99999999 or p_max not between 1 and 99999999 or p_min > p_max
    or exists (select 1 from unnest(p_categories) value where value is null or char_length(value) > 160
      or value !~ '^[a-z0-9]+(-[a-z0-9]+)*$')
    or exists (select 1 from unnest(p_sizes) value where value is null or char_length(btrim(value)) not between 1 and 20)
    or exists (select 1 from unnest(p_genders) value where value is null or value not in ('hombre', 'mujer', 'unisex'))
  then
    raise invalid_parameter_value using message = 'INVALID_INPUT';
  end if;

  return (
    with active as materialized (
      select * from private.catalog_active()
    ), categories as materialized (
      select category.*
      from active cross join lateral jsonb_to_recordset(snapshot->'categories')
        as category(id text, "parentId" text, slug text, name text, position integer)
    ), selection as (
      select array(select slug from categories where slug = any(p_categories) order by slug) as slugs
    ), live as materialized (
      select private.catalog_live_product(product) as product
      from active cross join lateral jsonb_array_elements(snapshot->'products') product
    ), searchable as (
      select product, product->>'gender' as gender, (product->>'priceCents')::integer as price,
        lower(extensions.unaccent(product->>'name')) collate "C" as normalized_name,
        category.slugs as categories, stock.sizes
      from live
      cross join lateral (
        select array_agg(slug) as slugs, string_agg(name, ' ') as names from categories
        where product->'categoryIds' ? id or id in (select "parentId" from categories where product->'categoryIds' ? id)
      ) category
      cross join lateral (
        select array_agg(distinct variant->>'size') filter (where variant->>'size' is not null) as sizes
        from jsonb_array_elements(product->'variants') variant where (variant->>'available')::boolean
      ) stock
      where product is not null and not exists (
        select from unnest(string_to_array(private.catalog_normalize(p_search), ' ')) word
        where strpos(private.catalog_normalize(concat_ws(' ', product->>'name', product->>'description', category.names)), word) = 0
      )
    ), matches as materialized (
      select searchable.*,
        (cardinality(selection.slugs) = 0 or coalesce(categories && selection.slugs, false)) as category_match,
        (coalesce(cardinality(p_sizes), 0) = 0 or coalesce(sizes && p_sizes, false)) as size_match,
        (coalesce(cardinality(p_genders), 0) = 0 or gender = any(p_genders)) as gender_match,
        ((p_min is null or price >= p_min) and (p_max is null or price <= p_max)) as price_match
      from searchable cross join selection
    ), filtered as materialized (
      select matches.*
      from matches
      where category_match and size_match and gender_match and price_match
    ), pagination as (
      select count(*) as total, least(p_page, greatest(1, (count(*) + 23) / 24)) as page from filtered
    )
    select jsonb_build_object('releaseId', release_id, 'serverTime', statement_timestamp(), 'setupMode', release_id is null,
      'total', total, 'page', page, 'pageSize', 24, 'categorySelection', selection.slugs,
      'items', (
        select coalesce(jsonb_agg(item order by row_num), '[]') from (
          select jsonb_build_object('id', product->'id', 'slug', product->'slug', 'name', product->'name',
            'priceCents', price,
            'thumbnail', jsonb_build_object('thumbPath', product#>'{images,0,thumbPath}',
              'thumbWidth', product#>'{images,0,thumbWidth}', 'thumbHeight', product#>'{images,0,thumbHeight}')) as item,
            row_number() over ordered as row_num
          from filtered window ordered as (
            order by case when p_order = 'precio-asc' then price end asc,
              case when p_order = 'precio-desc' then price end desc,
              normalized_name, (product->>'id')::uuid
          )
          order by row_num limit 24 offset (pagination.page - 1) * 24
        ) paged
      ),
      'facets', jsonb_build_object(
        'categories', (
          select coalesce(jsonb_agg(jsonb_build_object('slug', category.slug, 'name', category.name, 'parentSlug', parent.slug)
            order by coalesce(parent.position, category.position), coalesce(parent.slug, category.slug),
              parent.slug is not null, category.position, category.slug), '[]')
          from categories category left join categories parent on parent.id = category."parentId"
          where exists (select 1 from matches where size_match and gender_match and price_match and category.slug = any(matches.categories))
        ),
        'sizes', (
          select coalesce(jsonb_agg(size order by size), '[]') from (
            select distinct unnest(sizes) as size from matches where category_match and gender_match and price_match
          ) options
        ),
        'genders', (
          select coalesce(jsonb_agg(gender order by gender), '[]') from (
            select distinct gender from matches where category_match and size_match and price_match
          ) options
        ),
        'price', (
          select jsonb_build_object('min', min(price), 'max', max(price)) from matches where category_match and size_match and gender_match
        )
      )
    ) from active cross join pagination cross join selection
  );
end;
$$;

create or replace function public.catalog_product(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  active record;
  frozen jsonb;
  product jsonb;
  published boolean;
begin
  if p_slug is null or char_length(p_slug) > 160 or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise invalid_parameter_value using message = 'INVALID_INPUT';
  end if;

  select * into strict active from private.catalog_active();
  select item into frozen from jsonb_array_elements(active.snapshot->'products') item where item->>'slug' = p_slug;
  if frozen is not null then
    product := private.catalog_live_product(frozen);
    published := true;
  else
    published := exists (select from jsonb_array_elements(active.snapshot->'tombstones') item where item->>'slug' = p_slug);
  end if;

  if product is not null then
    product := product - 'categoryIds' || jsonb_build_object(
      'categories', (
        select coalesce(jsonb_agg(jsonb_build_object('slug', category->'slug', 'name', category->'name')
          order by (category->>'position')::integer, category->>'slug'), '[]')
        from jsonb_array_elements(active.snapshot->'categories') category where product->'categoryIds' ? (category->>'id')
      )
    );
  end if;
  return jsonb_build_object('releaseId', active.release_id, 'serverTime', statement_timestamp(), 'product', product,
    'code', case when product is not null then null when published then 'NOT_AVAILABLE' else 'NOT_FOUND' end);
end;
$$;

drop view private.catalog_ratings;
