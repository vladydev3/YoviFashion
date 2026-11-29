create function public.admin_save_category(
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
        product.description is not null and product.price_cents is not null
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
revoke all on function public.admin_save_category(text, uuid, integer, boolean, uuid, bigint) from public, anon, authenticated;
grant execute on function public.admin_save_category(text, uuid, integer, boolean, uuid, bigint) to authenticated;

create function private.valid_business_url(p_url text, p_pattern text)
returns boolean language sql immutable set search_path = '' as $$
  select p_url is null or (
    char_length(p_url) <= 2048 and p_url !~ '[[:space:]<>"\\]' and p_url ~ p_pattern
  );
$$;
revoke all on function private.valid_business_url(text, text) from public, anon, authenticated;

create function public.admin_save_business(p_settings jsonb, p_expected_revision bigint)
returns public.business_settings language plpgsql security definer set search_path = '' as $$
declare
  input public.business_settings;
  saved public.business_settings;
  item jsonb;
  has_open_day boolean := false;
begin
  if not private.is_admin() then raise insufficient_privilege using message = 'FORBIDDEN'; end if;
  if jsonb_typeof(p_settings) is distinct from 'object' then
    raise invalid_parameter_value using message = 'INVALID_BUSINESS';
  end if;
  if exists (
    select 1 from jsonb_each(p_settings) field
    where field.key <> 'schedule' and jsonb_typeof(field.value) not in ('string', 'null')
  ) then
    raise invalid_parameter_value using message = 'INVALID_BUSINESS';
  end if;

  input := jsonb_populate_record(null::public.business_settings, p_settings);
  input.name := nullif(btrim(input.name), '');
  input.description := nullif(btrim(input.description), '');
  input.address := nullif(btrim(input.address), '');
  input.phone := nullif(btrim(input.phone), '');
  input.email := nullif(btrim(input.email), '');
  if input.whatsapp_number is not null then
    if input.whatsapp_number !~ '^\+?[0-9().[:space:]-]+$' then
      raise invalid_parameter_value using message = 'INVALID_WHATSAPP';
    end if;
    input.whatsapp_number := regexp_replace(input.whatsapp_number, '[^0-9]', '', 'g');
    if input.whatsapp_number !~ '^[1-9][0-9]{7,14}$' then
      raise invalid_parameter_value using message = 'INVALID_WHATSAPP';
    end if;
  end if;
  if char_length(input.name) not between 2 and 80 or char_length(input.description) > 2000
    or char_length(input.address) > 250
    or (input.phone is not null and (char_length(input.phone) > 40
      or input.phone !~ '^\+?[0-9().[:space:]-]+$' or input.phone !~ '[0-9]'))
    or (input.email is not null and (char_length(input.email) > 254
      or input.email !~ '^[A-Za-z0-9._+%-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$'))
  then
    raise invalid_parameter_value using message = 'INVALID_BUSINESS';
  end if;
  if not private.valid_business_url(input.map_embed_url, '^https://www\.google\.com/maps/embed\?pb=[^#&]+(&[^#]*)?$')
    or not private.valid_business_url(input.map_directions_url, '^https://((www\.)?google\.com/maps([/?#].*)?|maps\.app\.goo\.gl/[^?#]+([?#].*)?)$')
    or not private.valid_business_url(input.instagram_url, '^https://(www\.)?instagram\.com/[A-Za-z0-9._]+/?([?#].*)?$')
    or not private.valid_business_url(input.facebook_url, '^https://((www|m)\.)?facebook\.com/([A-Za-z0-9.-]+/?([?#].*)?|profile\.php\?id=[0-9]+(&.*)?)$')
    or not private.valid_business_url(input.tiktok_url, '^https://(www\.)?tiktok\.com/@[A-Za-z0-9._]+/?([?#].*)?$')
  then
    raise invalid_parameter_value using message = 'INVALID_BUSINESS_URL';
  end if;

  if input.opening_status is null or input.opening_status not in ('closed_temporarily', 'weekly_schedule')
    or jsonb_typeof(input.schedule) is distinct from 'array'
  then
    raise invalid_parameter_value using message = 'INVALID_SCHEDULE';
  end if;
  if jsonb_array_length(input.schedule) <> 7 then
    raise invalid_parameter_value using message = 'INVALID_SCHEDULE';
  end if;
  for item in select value from jsonb_array_elements(input.schedule)
  loop
    if item = 'null'::jsonb then continue; end if;
    if jsonb_typeof(item) is distinct from 'object'
      or jsonb_typeof(item->'opens') is distinct from 'string'
      or jsonb_typeof(item->'closes') is distinct from 'string'
      or item->>'opens' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      or item->>'closes' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      or item->>'opens' >= item->>'closes'
      or item - 'opens' - 'closes' <> '{}'::jsonb
    then
      raise invalid_parameter_value using message = 'INVALID_SCHEDULE';
    end if;
    has_open_day := true;
  end loop;
  if input.opening_status = 'weekly_schedule' and not has_open_day then
    raise invalid_parameter_value using message = 'INVALID_SCHEDULE';
  end if;

  update public.business_settings
  set name = input.name, description = input.description, address = input.address, phone = input.phone,
    email = input.email, whatsapp_number = input.whatsapp_number, map_embed_url = input.map_embed_url,
    map_directions_url = input.map_directions_url, instagram_url = input.instagram_url, facebook_url = input.facebook_url,
    tiktok_url = input.tiktok_url, opening_status = input.opening_status, schedule = input.schedule,
    revision = revision + 1, updated_at = now()
  where id = 1 and revision = p_expected_revision returning * into saved;
  if not found then raise exception using errcode = 'PT409', message = 'EDIT_CONFLICT'; end if;
  update private.site_state set draft_revision = draft_revision + 1 where singleton;
  return saved;
end;
$$;
revoke all on function public.admin_save_business(jsonb, bigint) from public, anon, authenticated;
grant execute on function public.admin_save_business(jsonb, bigint) to authenticated;
