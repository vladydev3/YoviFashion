create function public.catalog_validate_cart(p_items jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  active record;
  lines jsonb := '[]'::jsonb;
  entry jsonb;
  frozen jsonb;
  product jsonb;
  variant jsonb;
  subtotal bigint;
  total bigint := 0;
begin
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise invalid_parameter_value using message = 'INVALID_INPUT';
  end if;
  if jsonb_array_length(p_items) > 30 or exists (
    select from jsonb_array_elements(p_items) item
    where jsonb_typeof(item) is distinct from 'object'
      or jsonb_typeof(item->'productId') is distinct from 'string'
      or jsonb_typeof(item->'variantId') is distinct from 'string'
      or item->>'productId' !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      or item->>'variantId' !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      or jsonb_typeof(item->'quantity') is distinct from 'number'
      or item->>'quantity' !~ '^(?:[1-9]|[1-9][0-9])$'
  ) or (select count(*) <> count(distinct lower(item->>'variantId')) from jsonb_array_elements(p_items) item) then
    raise invalid_parameter_value using message = 'INVALID_INPUT';
  end if;

  select * into strict active from private.catalog_active();
  for entry in select value from jsonb_array_elements(p_items) loop
    select value into frozen from jsonb_array_elements(active.snapshot->'products')
      where value->>'id' = lower(entry->>'productId');
    product := case when frozen is null then null else private.catalog_live_product(frozen) end;
    variant := null;
    if product is not null then
      select value into variant from jsonb_array_elements(product->'variants')
        where value->>'id' = lower(entry->>'variantId') and (value->>'available')::boolean;
    end if;
    subtotal := case when variant is null then null
      else (product->>'priceCents')::bigint * (entry->>'quantity')::bigint end;
    total := total + coalesce(subtotal, 0);
    lines := lines || jsonb_build_array(jsonb_build_object(
      'productId', entry->>'productId', 'variantId', entry->>'variantId', 'quantity', (entry->>'quantity')::integer,
      'available', variant is not null, 'name', product->'name', 'size', variant->'size', 'color', variant->'color',
      'priceCents', case when variant is null then null else (product->>'priceCents')::integer end,
      'subtotalCents', subtotal
    ));
  end loop;
  return jsonb_build_object('releaseId', active.release_id, 'serverTime', statement_timestamp(),
    'whatsappNumber', active.snapshot#>'{settings,whatsappNumber}', 'items', lines, 'totalCents', total);
end;
$$;

revoke all on function public.catalog_validate_cart(jsonb) from public, anon, authenticated;
grant execute on function public.catalog_validate_cart(jsonb) to anon, authenticated;
