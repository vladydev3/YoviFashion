alter table private.product_image_cleanup add column claimed boolean not null default false;
-- Keep removed paths reserved so a retried Storage request cannot delete a later upload at the same path.
alter table private.product_image_cleanup add column removed_at timestamptz;
create index product_image_cleanup_pending_idx on private.product_image_cleanup (created_at, path) where removed_at is null;

drop policy admin_remove_unreferenced_product_images on storage.objects;

create function private.can_upload_product_image(p_path text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then return false; end if;
  perform 1 from private.site_state where singleton for share;
  return not exists (select 1 from private.product_image_cleanup where path = p_path and claimed);
end;
$$;
revoke all on function private.can_upload_product_image(text) from public, anon, authenticated;
grant execute on function private.can_upload_product_image(text) to authenticated;

alter policy admin_upload_product_images on storage.objects with check (
  bucket_id = 'product-images' and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}/(detail|thumb)\.webp$'
  and private.can_upload_product_image(name)
);

create function private.protect_claimed_product_image()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform 1 from private.site_state where singleton for share;
  if exists (
    select 1 from private.product_image_cleanup where claimed and path in (new.detail_path, new.thumb_path)
  ) then
    raise invalid_parameter_value using message = 'INVALID_IMAGES';
  end if;
  return new;
end;
$$;
revoke all on function private.protect_claimed_product_image() from public, anon, authenticated;
create trigger protect_claimed_product_image before insert or update on public.product_images
for each row execute function private.protect_claimed_product_image();

create function public.local_claim_image_cleanup()
returns text[] language plpgsql security definer set search_path = '' as $$
declare
  paths text[];
begin
  perform 1 from private.site_state where singleton for update;
  with published_paths as materialized (
    select image->>'detailPath' as detail, image->>'thumbPath' as thumb
    from private.site_state state
    join private.catalog_releases release on release.id in (state.active_release_id, state.pending_release_id)
    cross join lateral jsonb_array_elements(release.snapshot->'products') product
    cross join lateral jsonb_array_elements(product->'images') image
  ), eligible as (
    select path from private.product_image_cleanup entry
    where entry.removed_at is null
      and not exists (select 1 from public.product_images img where entry.path in (img.detail_path, img.thumb_path))
      and not exists (select 1 from published_paths img where entry.path in (img.detail, img.thumb))
    order by created_at, path limit 100
  ), claimed as (
    update private.product_image_cleanup entry set claimed = true
    from eligible where entry.path = eligible.path returning entry.path
  )
  select coalesce(array_agg(path order by path), '{}') into paths from claimed;
  return paths;
end;
$$;

create function public.local_finish_image_cleanup(p_paths text[])
returns integer language sql security definer set search_path = '' as $$
  with removed as (
    update private.product_image_cleanup entry set removed_at = clock_timestamp()
    where entry.claimed and entry.removed_at is null and entry.path = any(p_paths)
      and not exists (select 1 from storage.objects where bucket_id = 'product-images' and name = entry.path)
    returning 1
  ) select count(*)::integer from private.product_image_cleanup entry
  where entry.claimed and entry.removed_at is null and entry.path = any(p_paths)
    and exists (select 1 from storage.objects where bucket_id = 'product-images' and name = entry.path);
$$;
revoke all on function public.local_claim_image_cleanup(), public.local_finish_image_cleanup(text[]) from public, anon, authenticated;
grant execute on function public.local_claim_image_cleanup(), public.local_finish_image_cleanup(text[]) to service_role;
