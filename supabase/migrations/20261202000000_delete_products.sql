alter table private.ratings
  drop constraint ratings_product_id_fkey,
  add constraint ratings_product_id_fkey foreign key (product_id) references public.products(id) on delete cascade;

create function public.admin_delete_product(p_product_id uuid, p_expected_revision bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  pending_id uuid;
begin
  if not private.is_admin() then raise insufficient_privilege using message = 'FORBIDDEN'; end if;

  delete from public.products where id = p_product_id and revision = p_expected_revision;
  if not found then raise exception using errcode = 'PT409', message = 'EDIT_CONFLICT'; end if;

  -- Recheck after the delete so freezing cannot race it, without waiting on activation that needs the product row.
  select pending_release_id into pending_id from private.site_state where singleton for update nowait;
  if exists (
    select from private.catalog_releases release where release.id = pending_id
      and (release.product_revisions ? p_product_id::text
        or release.snapshot->'tombstones' @> jsonb_build_array(jsonb_build_object('id', p_product_id)))
  ) then
    raise exception using errcode = 'PT409', message = 'PRODUCT_IN_PENDING_PUBLICATION';
  end if;
  update private.site_state set draft_revision = draft_revision + 1 where singleton;
exception when lock_not_available then
  raise exception using errcode = 'PT409', message = 'CATALOG_BUSY';
end;
$$;

revoke all on function public.admin_delete_product(uuid, bigint) from public, anon, authenticated;
grant execute on function public.admin_delete_product(uuid, bigint) to authenticated;

create or replace function private.catalog_live_product(p_product jsonb)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  hidden boolean;
  variants jsonb;
  has_stock boolean;
  missing_stock boolean;
begin
  select is_hidden into hidden from private.product_runtime where product_id = (p_product->>'id')::uuid;
  if not found or hidden then return null; end if;

  select jsonb_agg(item || jsonb_build_object('available', stock.is_available) order by ordinality),
    bool_or(stock.is_available), bool_or(stock.variant_id is null)
    into variants, has_stock, missing_stock
  from jsonb_array_elements(p_product->'variants') with ordinality as published(item, ordinality)
  left join private.variant_runtime stock on stock.variant_id = (item->>'id')::uuid;
  if variants is null or missing_stock then
    raise data_exception using message = 'CATALOG_INCONSISTENT';
  end if;
  if not has_stock then return null; end if;
  return jsonb_set(p_product, '{variants}', variants);
end;
$$;
