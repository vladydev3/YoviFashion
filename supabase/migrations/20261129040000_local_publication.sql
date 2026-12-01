create extension if not exists pgcrypto with schema extensions;

create table private.catalog_releases (
  id uuid primary key,
  request_id uuid not null unique,
  source_revision bigint not null,
  status text not null check (status in ('queued', 'building', 'active', 'superseded', 'failed')),
  snapshot jsonb,
  snapshot_hash text not null,
  product_revisions jsonb,
  runner_id uuid,
  created_by uuid not null,
  created_at timestamptz not null,
  activated_at timestamptz,
  error text
);

alter table private.site_state
  add column active_release_id uuid references private.catalog_releases(id),
  add column pending_release_id uuid references private.catalog_releases(id);
revoke all on private.catalog_releases from public, anon, authenticated;

create function private.business_snapshot()
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'name', name, 'description', description, 'address', address, 'locality', locality, 'city', city, 'country', country,
    'whatsappNumber', whatsapp_number, 'phone', phone, 'email', email, 'openingStatus', opening_status, 'schedule', schedule,
    'mapEmbedUrl', map_embed_url, 'mapDirectionsUrl', map_directions_url,
    'instagramUrl', instagram_url, 'facebookUrl', facebook_url, 'tiktokUrl', tiktok_url
  ) from public.business_settings where id = 1;
$$;

create view private.publication_products as
select product.id, product.name, product.slug, product.revision, product.ever_published, runtime.is_hidden,
  to_jsonb(array_remove(array[
    case when product.description is null or product.description !~ '[^[:space:]]' then 'description' end,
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
revoke all on private.publication_products from public, anon, authenticated;

create function private.publication_review()
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'issues', issues, 'result',
    case when is_hidden then 'retired'
      when issues = '[]' then 'included'
      when ever_published then 'blocked'
      else 'excluded' end
  ) order by name, id), '[]')
  from private.publication_products;
$$;

create function public.admin_publication_status(p_review boolean default false)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise insufficient_privilege using message = 'FORBIDDEN'; end if;
  return (
    select jsonb_build_object(
      'draftRevision', state.draft_revision,
      'active', (select jsonb_build_object('id', id, 'revision', source_revision, 'at', activated_at)
        from private.catalog_releases where id = state.active_release_id),
      'pending', (select jsonb_build_object('id', id, 'revision', source_revision, 'status', status)
        from private.catalog_releases where id = state.pending_release_id),
      'lastError', (select error from private.catalog_releases order by created_at desc, id desc limit 1),
      'review', case when p_review then private.publication_review() end
    ) from private.site_state state where singleton
  );
end;
$$;

create function public.admin_freeze_publication(p_request_id uuid, p_expected_revision bigint)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  state private.site_state;
  release_id uuid := gen_random_uuid();
  existing_id uuid;
  frozen_at timestamptz := clock_timestamp();
  frozen jsonb;
  revisions jsonb;
  blocked boolean;
  serialized bytea;
begin
  if not private.is_admin() then raise insufficient_privilege using message = 'FORBIDDEN'; end if;
  if p_request_id is null then raise invalid_parameter_value using message = 'INVALID_INPUT'; end if;

  -- Product editors take their table lock before updating the site revision.
  lock table public.products in exclusive mode;
  select * into state from private.site_state where singleton for update;
  select id into existing_id from private.catalog_releases where request_id = p_request_id;
  if found then return existing_id; end if;
  if state.pending_release_id is not null then raise exception using errcode = 'PT409', message = 'PUBLICATION_PENDING'; end if;
  if state.draft_revision is distinct from p_expected_revision then
    raise exception using errcode = 'PT409', message = 'PUBLICATION_DRAFT_CHANGED';
  end if;
  if exists (select 1 from private.catalog_releases where id = state.active_release_id and source_revision = state.draft_revision) then
    raise exception using errcode = 'PT409', message = 'PUBLICATION_NO_CHANGES';
  end if;

  select jsonb_build_object(
    'schemaVersion', 1, 'releaseId', release_id, 'sourceRevision', state.draft_revision, 'createdAt', frozen_at,
    'settings', private.business_snapshot(),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'parentId', parent_id, 'name', name, 'slug', slug, 'position', position
    ) order by parent_id nulls first, position, id), '[]') from public.categories where is_active),
    'products', coalesce(jsonb_agg(payload order by id) filter (where not is_hidden and issues = '[]'), '[]'),
    'tombstones', coalesce(jsonb_agg(jsonb_build_object('id', id, 'slug', slug) order by id)
      filter (where is_hidden and ever_published), '[]')
  ), coalesce(jsonb_object_agg(id, revision) filter (where not is_hidden and issues = '[]'), '{}'),
    coalesce(bool_or(not is_hidden and ever_published and issues <> '[]'), false)
  into frozen, revisions, blocked
  from private.publication_products;
  if blocked then raise invalid_parameter_value using message = 'PUBLICATION_INVALID_PRODUCTS'; end if;
  serialized := convert_to(frozen::text, 'UTF8');
  if octet_length(serialized) > 10485760 then raise invalid_parameter_value using message = 'PUBLICATION_TOO_LARGE'; end if;

  insert into private.catalog_releases(id, request_id, source_revision, status, snapshot, snapshot_hash,
    product_revisions, created_by, created_at)
  values (release_id, p_request_id, state.draft_revision, 'queued', frozen,
    encode(extensions.digest(serialized, 'sha256'), 'hex'), revisions, auth.uid(), frozen_at);
  update private.site_state set pending_release_id = release_id where singleton;
  return release_id;
end;
$$;

create function private.protect_pending_product()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from private.site_state state join private.catalog_releases release on release.id = state.pending_release_id
    where release.product_revisions ? old.id::text
  ) then
    raise exception using errcode = 'PT409', message = 'PRODUCT_IN_PENDING_PUBLICATION';
  end if;
  return old;
end;
$$;
create trigger protect_pending_product before delete on public.products
for each row execute function private.protect_pending_product();

create function private.track_product_visibility()
returns trigger language plpgsql set search_path = '' as $$
begin
  update private.site_state set draft_revision = draft_revision + 1 where singleton;
  return new;
end;
$$;
create trigger track_product_visibility after update of is_hidden on private.product_runtime
for each row when (old.is_hidden is distinct from new.is_hidden) execute function private.track_product_visibility();

create function public.local_begin_publication(p_runner_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  pending_id uuid;
  active_id uuid;
  release private.catalog_releases;
begin
  if p_runner_id is null then raise invalid_parameter_value using message = 'INVALID_INPUT'; end if;
  select pending_release_id, active_release_id into pending_id, active_id from private.site_state where singleton for update;
  delete from private.catalog_releases where status in ('superseded', 'failed') and created_at < now() - interval '30 days';
  if pending_id is not null then
    update private.catalog_releases set status = 'building', runner_id = p_runner_id
    where id = pending_id and (status = 'queued' or runner_id = p_runner_id) returning * into release;
    if not found then raise exception using errcode = 'PT409', message = 'PUBLICATION_BUILD_IN_PROGRESS'; end if;
  elsif active_id is not null then
    select * into release from private.catalog_releases where id = active_id;
  else
    return null;
  end if;
  return jsonb_build_object('releaseId', release.id, 'snapshotHash', release.snapshot_hash,
    'serialized', release.snapshot::text, 'pending', pending_id is not null);
end;
$$;

create function public.local_finish_publication(p_release_id uuid, p_snapshot_hash text, p_runner_id uuid, p_error text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  state private.site_state;
  candidate private.catalog_releases;
begin
  lock table public.products in exclusive mode;
  select * into state from private.site_state where singleton for update;
  select * into candidate from private.catalog_releases where id = p_release_id;
  if candidate.snapshot_hash is distinct from p_snapshot_hash or p_snapshot_hash is null then
    raise exception using errcode = 'PT409', message = 'PUBLICATION_MISMATCH';
  end if;
  if state.active_release_id = p_release_id and p_error is null then return; end if;
  if state.pending_release_id is distinct from p_release_id or candidate.status <> 'building'
    or candidate.runner_id is distinct from p_runner_id then
    raise exception using errcode = 'PT409', message = 'PUBLICATION_MISMATCH';
  end if;
  if p_error is not null then
    update private.catalog_releases set status = 'failed', snapshot = null, product_revisions = null, error = left(p_error, 200)
    where id = p_release_id;
    update private.site_state set pending_release_id = null where singleton;
    return;
  end if;

  update public.products product set ever_published = true, slug = frozen->>'slug'
  from jsonb_array_elements(candidate.snapshot->'products') frozen
  where product.id = (frozen->>'id')::uuid and not product.ever_published;
  update private.catalog_releases set status = 'superseded', snapshot = null, product_revisions = null
  where id = state.active_release_id;
  update private.catalog_releases set status = 'active', activated_at = clock_timestamp() where id = p_release_id;
  update private.site_state set active_release_id = p_release_id, pending_release_id = null where singleton;
end;
$$;

create or replace function public.catalog_settings()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'releaseId', release.id, 'serverTime', statement_timestamp(), 'setupMode', release.id is null,
    'settings', coalesce(release.snapshot->'settings', jsonb_build_object(
      'name', null, 'whatsappNumber', null, 'locality', 'Regla', 'city', 'La Habana', 'country', 'Cuba',
      'openingStatus', 'closed_temporarily'
    ))
  ) from private.site_state state left join private.catalog_releases release on release.id = state.active_release_id
  where singleton;
$$;

create function private.published_availability(p_variants jsonb)
returns bigint language sql stable set search_path = '' as $$
  select count(*) from jsonb_array_elements(p_variants) variant
  join private.variant_runtime stock on stock.variant_id = (variant->>'id')::uuid
  where stock.is_available;
$$;

create function public.catalog_local_visibility()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('releaseId', release.id, 'productIds', (
    select coalesce(jsonb_agg(runtime.product_id), '[]') from jsonb_array_elements(release.snapshot->'products') product
    join private.product_runtime runtime on runtime.product_id = (product->>'id')::uuid
    where not runtime.is_hidden and private.published_availability(product->'variants') > 0
  )) from private.site_state state left join private.catalog_releases release on release.id = state.active_release_id
  where singleton;
$$;

drop function public.admin_list_products(text, integer, boolean);
create function public.admin_list_products(p_search text, p_page integer, p_hidden boolean default null, p_state text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise insufficient_privilege using message = 'FORBIDDEN'; end if;
  if p_page is null or p_page < 1 or char_length(p_search) > 100
    or p_state not in ('borrador', 'disponible', 'agotado', 'retirado', 'por-publicar') then
    raise invalid_parameter_value using message = 'INVALID_INPUT';
  end if;
  return (
    with active as (
      select release.snapshot, release.product_revisions
      from private.site_state state left join private.catalog_releases release on release.id = state.active_release_id
      where singleton
    ), published as (
      select payload from active cross join lateral jsonb_array_elements(active.snapshot->'products') payload
    ), matches as (
      select product.id, product.name, product.price_cents, product.ever_published, runtime.is_hidden, runtime.revision,
        case when runtime.is_hidden then 'retirado'
          when not product.ever_published then 'borrador'
          when published.payload is null then 'por-publicar'
          when stock.available > 0 then 'disponible' else 'agotado' end as state,
        case when runtime.is_hidden then published.payload is not null
          else published.payload is null or product.revision <> (active.product_revisions->>product.id::text)::bigint
            or published.payload->'categoryIds' is distinct from (
              select coalesce(jsonb_agg(category.id order by category.id), '[]')
              from public.product_categories link join public.categories category on category.id = link.category_id
              where link.product_id = product.id and category.is_active
            ) end as pending,
        stock.available
      from public.products product
      join private.product_runtime runtime on runtime.product_id = product.id
      cross join active
      left join published on (published.payload->>'id')::uuid = product.id
      cross join lateral (
        select case when published.payload is not null then private.published_availability(published.payload->'variants')
          else (select count(*) from public.variants variant join private.variant_runtime stock on stock.variant_id = variant.id
            where variant.product_id = product.id and not variant.is_retired and stock.is_available)
          end as available
      ) stock
      where (p_hidden is null or runtime.is_hidden = p_hidden)
        and strpos(lower(product.name), lower(coalesce(p_search, ''))) > 0
    ), filtered as (
      select * from matches where p_state is null or state = p_state
    ), pagination as (
      select count(*) as total, least(p_page, greatest(1, (count(*) + 23) / 24)) as page from filtered
    )
    select jsonb_build_object('total', total, 'page', page, 'items', (
      select coalesce(jsonb_agg(to_jsonb(item) order by item.name, item.id), '[]') from (
        select filtered.*, (select thumb_path from public.product_images where product_id = filtered.id and position = 0) as thumb_path
        from filtered order by name, id limit 24 offset (pagination.page - 1) * 24
      ) item
    )) from pagination
  );
end;
$$;

revoke all on function private.business_snapshot(), private.publication_review(), private.protect_pending_product(),
  private.track_product_visibility(), private.published_availability(jsonb) from public, anon, authenticated;
revoke all on function public.admin_publication_status(boolean), public.admin_freeze_publication(uuid, bigint),
  public.admin_list_products(text, integer, boolean, text), public.catalog_local_visibility(),
  public.local_begin_publication(uuid), public.local_finish_publication(uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_publication_status(boolean), public.admin_freeze_publication(uuid, bigint),
  public.admin_list_products(text, integer, boolean, text) to authenticated;
grant execute on function public.catalog_local_visibility() to anon, authenticated;
grant execute on function public.local_begin_publication(uuid), public.local_finish_publication(uuid, text, uuid, text) to service_role;
