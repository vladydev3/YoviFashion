begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(52);

update private.site_state set active_release_id = null;
set local role anon;
select is(catalog_list()->>'setupMode', 'true', 'la preparación es un estado normal');
select is(catalog_product('desconocido')->>'code', 'NOT_FOUND', 'un slug desconocido no se expone');
select throws_ok($$select catalog_list(p_min => 200, p_max => 100)$$, '22023', 'INVALID_INPUT', 'la API valida el rango');
reset role;
select ok(not has_function_privilege('anon', 'private.catalog_active()', 'EXECUTE'), 'el snapshot completo no es accesible');
select ok(not has_table_privilege('anon', 'private.ratings', 'SELECT'), 'las filas de votos son privadas');

create temp table catalog_fixture as
select n, gen_random_uuid() as product_id, gen_random_uuid() as variant_id, gen_random_uuid() as second_id,
  case n when 1 then 'Pullover Coral' when 2 then 'Camiseta Lisa' else 'Producto ' || lpad(n::text, 2, '0') end as name
from generate_series(1, 30) n;

insert into public.products (id, name, slug)
select product_id, name || ' en borrador', 'catalog-tap-' || n from catalog_fixture;
insert into private.product_runtime (product_id, is_hidden)
select product_id, n = 28 from catalog_fixture;
insert into public.variants (id, product_id, size, color, position)
select variant_id, product_id, case when n in (1, 2) then 'M' end, case n when 1 then 'Rojo' when 2 then 'Verde' end, 0
from catalog_fixture
union all select second_id, product_id, 'XL', 'Azul', 1 from catalog_fixture where n = 1;
insert into private.variant_runtime (variant_id, is_available)
select variant_id, n <> 27 from catalog_fixture
union all select second_id, false from catalog_fixture where n = 1;
insert into private.ratings (product_id, score, voter_hash, status)
select product_id, score, label, status
from catalog_fixture join (values
  (1, 4, 'a', 'approved'), (1, 4, 'b', 'approved'), (1, 5, 'c', 'pending'),
  (2, 4, 'd', 'approved'), (2, 1, 'e', 'rejected'), (3, 5, 'f', 'approved')
) vote(n, score, label, status) using (n);

create temp table catalog_snapshot as
select gen_random_uuid() as release_id, jsonb_build_object(
  'categories', (
    select jsonb_agg(jsonb_build_object('id', id, 'slug', slug, 'name', name, 'parentId', parent_id, 'position', position))
    from categories where slug in ('ropa', 'pantalones', 'perfumes')
  ),
  'products', (
    select jsonb_agg(jsonb_build_object(
      'id', product_id, 'slug', 'catalog-tap-' || n, 'name', name,
      'description', case n when 1 then 'Algodón suave' when 2 then 'Algodon fresco' else 'Descripción' end,
      'gender', case n when 1 then 'hombre' when 2 then 'mujer' else 'unisex' end,
      'variantMode', case when n in (1, 2) then 'size_color' else 'none' end,
      'priceCents', case when n in (1, 2) then 1299 else 2000 end,
      'categoryIds', (
        select jsonb_agg(id) from categories where slug = case when n in (1, 2) then 'pantalones' else 'perfumes' end
          or (n = 1 and slug = 'ropa')
      ),
      'images', jsonb_build_array(jsonb_build_object('thumbPath', product_id || '/' || second_id || '/thumb.webp',
        'detailPath', product_id || '/' || second_id || '/detail.webp', 'thumbWidth', 120, 'thumbHeight', 120,
        'detailWidth', 300, 'detailHeight', 300)),
      'variants', (
        select jsonb_agg(jsonb_build_object('id', id, 'size', size, 'color', color, 'available', true) order by position)
        from variants where variants.product_id = fixture.product_id
      )
    )) from catalog_fixture fixture where n <= 28
  ),
  'settings', jsonb_build_object('whatsappNumber', '5351234567'),
  'tombstones', (select jsonb_build_array(jsonb_build_object('id', product_id, 'slug', 'catalog-tap-29'))
    from catalog_fixture where n = 29)
) as snapshot;
insert into private.catalog_releases (id, request_id, source_revision, status, snapshot, snapshot_hash, created_by, created_at)
select release_id, gen_random_uuid(), 1, 'active', snapshot || jsonb_build_object('releaseId', release_id), '', gen_random_uuid(), now()
from catalog_snapshot;
update private.site_state set active_release_id = (select release_id from catalog_snapshot);

set local role anon;
select is(catalog_list()->>'total', '26', 'solo se listan los visibles de la versión activa');
select is(jsonb_array_length(catalog_list()->'items'), 24, 'la página tiene 24 productos');
select is(catalog_list(p_page => 99)->>'page', '2', 'una página fuera de rango se ajusta');
select is(jsonb_array_length(catalog_list(p_page => 2)->'items'), 2, 'la última página devuelve el resto');
select is(catalog_list(p_search => '   T-SHIRTS   ALGODÓN   PANTALONES   ')->>'total', '2', 'busca equivalencias, tildes y palabras repartidas');
select is(catalog_list(p_search => ' Coral   pullover')->>'total', '1', 'busca el alias en ambos lados y normaliza espacios');
select is(catalog_list(p_search => 'en borrador')->>'total', '0', 'no busca sobre el borrador');
select is(catalog_list(p_categories => array['ropa','pantalones'], p_sizes => array['M'],
  p_genders => array['hombre','mujer'], p_min => 1299, p_max => 1299)->>'total', '2',
  'combina OR y AND, deduplica multicategoría, incluye descendientes y usa precio inclusivo');
select is(catalog_list(p_sizes => array['XL'])->>'total', '0', 'una talla agotada no coincide');
select is(catalog_list(p_sizes => array['XL'])#>'{facets,sizes}', '["M"]'::jsonb, 'facetas excluyen su dimensión y omiten stock agotado');
select is(catalog_list(p_categories => array['ropa'], p_search => 'coral')#>>'{facets,categories,1,slug}', 'pantalones',
  'la faceta de categoría presenta descendientes bajo su padre');
select is(catalog_list(p_order => 'precio-desc')#>>'{items,0,name}', 'Producto 03', 'precio descendente con desempate por nombre');
select is(catalog_list(p_order => 'valoracion')#>>'{items,0,slug}', 'catalog-tap-3', 'valoración ordena por promedio');
select is(catalog_list(p_order => 'valoracion')#>>'{items,1,slug}', 'catalog-tap-1', 'valoración desempata por cantidad aprobada');
select ok(not (catalog_list()#>'{items,0}' ?| array['description', 'variants', 'images']), 'tarjetas solo incluyen resumen y miniatura');
select is(catalog_product('catalog-tap-1')#>>'{product,rating,count}', '2', 'la ficha cuenta solo votos aprobados');
select is(catalog_product('catalog-tap-1')#>>'{product,variants,1,available}', 'false', 'la disponibilidad actual sustituye a la congelada');
select is(catalog_product('catalog-tap-27')->>'code', 'NOT_AVAILABLE', 'el agotado tiene aviso');
select is(catalog_product('catalog-tap-28')->>'code', 'NOT_AVAILABLE', 'el retirado después de publicar tiene aviso');
select is(catalog_product('catalog-tap-29')->>'code', 'NOT_AVAILABLE', 'el retirado de la publicación conserva su aviso');
select is(catalog_product('catalog-tap-30')->>'code', 'NOT_FOUND', 'un borrador nuevo no es público ni por enlace directo');
select is(catalog_product('catalog-tap-28')->'product', 'null'::jsonb, 'un retirado no devuelve contenido');
reset role;

select set_config('test.cart', (select jsonb_agg(jsonb_build_object('productId', product_id, 'variantId', variant_id,
  'quantity', case when n = 1 then 3 else 1 end) order by n)::text from catalog_fixture where n in (1, 27, 28, 30)), true);
set local role anon;
select is(catalog_validate_cart(current_setting('test.cart')::jsonb)#>>'{items,0,subtotalCents}', '3897', 'calcula el subtotal en centavos');
select is(catalog_validate_cart(current_setting('test.cart')::jsonb)->>'totalCents', '3897', 'excluye las líneas no disponibles del total');
select is(catalog_validate_cart(current_setting('test.cart')::jsonb)#>>'{items,0,name}', 'Pullover Coral', 'usa el nombre publicado, no el borrador');
select is(catalog_validate_cart(current_setting('test.cart')::jsonb)#>>'{items,1,available}', 'false', 'marca agotado como no disponible');
select is(catalog_validate_cart(current_setting('test.cart')::jsonb)#>>'{items,2,available}', 'false', 'marca oculto como no disponible');
select is(catalog_validate_cart(current_setting('test.cart')::jsonb)#>>'{items,3,available}', 'false', 'no expone un borrador nuevo');
select is(catalog_validate_cart(current_setting('test.cart')::jsonb)->>'whatsappNumber', '5351234567', 'usa el contacto de la publicación activa');
select throws_ok($$select catalog_validate_cart('[{"productId":"bad","variantId":"bad","quantity":1}]')$$,
  '22023', 'INVALID_INPUT', 'rechaza identificadores inválidos');
select throws_ok($$select catalog_validate_cart('[{"productId":"00000000-0000-0000-0000-000000000000","variantId":"00000000-0000-0000-0000-000000000001","quantity":100}]')$$,
  '22023', 'INVALID_INPUT', 'rechaza cantidades fuera del límite');
reset role;

update private.variant_runtime set is_available = false where variant_id = (select variant_id from catalog_fixture where n = 1);
select is(catalog_list(p_search => 'coral')->>'total', '0', 'agotar la última variante se refleja sin publicar');
update private.variant_runtime set is_available = true where variant_id = (select second_id from catalog_fixture where n = 1);
select is(catalog_product('catalog-tap-1')#>>'{product,variants,1,available}', 'true', 'reponer una variante recupera la ficha sin publicar');

delete from private.admin_account;
insert into auth.users (id, email) values ('84ffdc28-c81d-40fb-9694-6c14dce15701', 'eliminar-pruebas@example.test');
insert into private.admin_account (user_id) values ('84ffdc28-c81d-40fb-9694-6c14dce15701');
update public.products set ever_published = true where id = (select product_id from catalog_fixture where n = 1);
insert into public.product_images (id, product_id, position, detail_path, thumb_path, detail_width, detail_height,
  detail_bytes, thumb_width, thumb_height, thumb_bytes)
select second_id, product_id, 0, product_id || '/' || second_id || '/detail.webp',
  product_id || '/' || second_id || '/thumb.webp', 300, 300, 100, 120, 120, 100
from catalog_fixture where n = 1;
select ok(not has_function_privilege('anon', 'public.admin_delete_product(uuid,bigint)', 'EXECUTE'), 'el público no puede eliminar');
set local role authenticated;
set local request.jwt.claim.sub = '84ffdc28-c81d-40fb-9694-6c14dce15702';
select throws_ok($$select admin_delete_product(gen_random_uuid(), 1)$$,
  '42501', 'FORBIDDEN', 'un usuario autenticado sin acceso no puede eliminar');
set local request.jwt.claim.sub = '84ffdc28-c81d-40fb-9694-6c14dce15701';
create temp table deletion_fixture as select id from products where slug in ('catalog-tap-1', 'catalog-tap-30');
select throws_ok($$select admin_delete_product((select id from products where slug = 'catalog-tap-1'), 2)$$,
  'PT409', 'EDIT_CONFLICT', 'una revisión obsoleta no elimina el producto');
select throws_ok($$select admin_delete_draft((select id from products where slug = 'catalog-tap-1'), 1)$$,
  '22023', 'PUBLISHED_PRODUCT', 'la operación anterior sigue limitada a borradores');
select lives_ok($$select admin_delete_product((select id from products where slug = 'catalog-tap-1'), 1)$$,
  'se elimina un producto de la versión activa');
select lives_ok($$select admin_delete_product((select id from products where slug = 'catalog-tap-30'), 1)$$,
  'también se puede eliminar un borrador');
select is((select count(*) from products where id in (select id from deletion_fixture)), 0::bigint, 'los productos desaparecen del panel');
reset role;
select is((select count(*) from private.ratings where product_id = (select product_id from catalog_fixture where n = 1)),
  0::bigint, 'se eliminan las valoraciones del producto');
set constraints queue_removed_product_image immediate;
select is((select count(*) from private.product_image_cleanup entry join catalog_fixture fixture
  on entry.path like fixture.product_id || '/' || fixture.second_id || '/%' where fixture.n = 1),
  2::bigint, 'se registran ambas versiones de la foto para limpieza');
select ok(not exists (select from unnest(local_claim_image_cleanup()) path join catalog_fixture fixture
  on path like fixture.product_id || '/' || fixture.second_id || '/%' where fixture.n = 1),
  'la publicación activa sigue protegiendo las fotos del producto eliminado');
set local role anon;
select is(catalog_list()->>'total', '25', 'el catálogo omite el producto eliminado y mantiene los demás');
select is(catalog_product('catalog-tap-1')->>'code', 'NOT_AVAILABLE', 'la ficha congelada queda indisponible');
select is(catalog_validate_cart(current_setting('test.cart')::jsonb)#>>'{items,0,available}', 'false', 'el carrito rechaza la variante eliminada');
select is(catalog_local_visibility()->'productIds' ? (current_setting('test.cart')::jsonb#>>'{0,productId}'),
  false, 'las rutas en desarrollo dejan de considerar visible el producto eliminado');
reset role;

select * from finish();
rollback;
