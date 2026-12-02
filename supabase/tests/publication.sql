begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(34);

update private.site_state set active_release_id = null, pending_release_id = null;
set constraints queue_removed_product_image immediate;
delete from public.products;
delete from private.product_image_cleanup;
set constraints queue_removed_product_image deferred;
delete from private.admin_account;
insert into auth.users (id, email) values ('bb82ff4e-8991-4f9d-8eb3-91e406d0a672', 'publicacion-pruebas@example.test');
insert into private.admin_account (user_id) values ('bb82ff4e-8991-4f9d-8eb3-91e406d0a672');

set local role anon;
select ok((catalog_settings()->>'setupMode')::boolean, 'sin publicación indica preparación');
select ok(not has_function_privilege('public.admin_publication_status(boolean)', 'EXECUTE'), 'anon no puede revisar borradores');
select ok(not has_function_privilege('public.local_finish_publication(uuid,text,uuid,text)', 'EXECUTE'), 'anon no puede activar');
reset role;
set local request.jwt.claim.sub = 'bb82ff4e-8991-4f9d-8eb3-91e406d0a672';
set local role authenticated;
select ok(not has_function_privilege('public.local_claim_image_cleanup()', 'EXECUTE'), 'el navegador no puede reclamar eliminaciones');
create temp table fixture as
select (admin_save_product('Completo publicación TAP', null, 'unisex', 1299,
  array[(select id from categories where slug = 'pantalones')])).id;
select admin_save_product('Incompleto publicación TAP', null, 'unisex', null, '{}');
reset role;
insert into storage.objects (bucket_id, name, metadata)
select 'product-images', fixture.id || '/bb82ff4e-8991-4f9d-8eb3-91e406d0a673/' || path,
  '{"mimetype":"image/webp","size":100}'::jsonb from fixture cross join unnest(array['detail.webp','thumb.webp']) path;

set local role authenticated;
select admin_save_product('Completo publicación TAP', null, 'unisex', 1299,
  array[(select id from categories where slug = 'pantalones')], (select id from fixture), 1, null, null,
  '[{"id":"bb82ff4e-8991-4f9d-8eb3-91e406d0a673","detail_width":100,"detail_height":100,"detail_bytes":100,
    "thumb_width":90,"thumb_height":90,"thumb_bytes":100}]');
select is(admin_publication_status(true)#>>'{review,1,result}', 'excluded', 'el borrador incompleto se excluye explícitamente');
select is(admin_publication_status(true)#>>'{review,0,result}', 'included', 'el producto sin descripción se incluye');
select admin_queue_image_cleanup((select id from fixture), array[(select detail_path from product_images where product_id = (select id from fixture))]);
reset role;
select is(cardinality(local_claim_image_cleanup()), 0, 'la cola protege una foto que solo referencia el borrador');
set local role authenticated;
select throws_ok($$select admin_freeze_publication(gen_random_uuid(), 0)$$,
  'PT409', 'PUBLICATION_DRAFT_CHANGED', 'una revisión obsoleta no se congela');
create temp table frozen as select admin_freeze_publication('bb82ff4e-8991-4f9d-8eb3-91e406d0a674',
  (admin_publication_status()->>'draftRevision')::bigint) id;
select is(admin_freeze_publication('bb82ff4e-8991-4f9d-8eb3-91e406d0a674', 0), (select id from frozen), 'el intento se repite con la misma clave');
select throws_ok($$select admin_freeze_publication(gen_random_uuid(), 0)$$,
  'PT409', 'PUBLICATION_PENDING', 'no se crean dos publicaciones pendientes');
select throws_ok($$select admin_delete_draft((select id from fixture), 2)$$,
  'PT409', 'PRODUCT_IN_PENDING_PUBLICATION', 'la identidad congelada sobrevive hasta completar el intento');
select throws_ok($$select admin_delete_product((select id from fixture), 2)$$,
  'PT409', 'PRODUCT_IN_PENDING_PUBLICATION', 'la operación nueva también protege los productos de la versión congelada');
select ok(catalog_local_visibility()->>'releaseId' is null, 'el público nunca lee el candidato');
select admin_save_product('Nombre guardado durante la compilación', null, 'unisex', 1299,
  array[(select id from categories where slug = 'pantalones')], (select id from fixture), 2, null, null, '[]');
reset role;
select is(cardinality(local_claim_image_cleanup()), 0, 'la cola protege una foto referenciada por la publicación pendiente');
create temp table worker as select 'bb82ff4e-8991-4f9d-8eb3-91e406d0a675'::uuid id;
create temp table build as select local_begin_publication((select id from worker)) payload;
select throws_ok($$select local_begin_publication(gen_random_uuid())$$,
  'PT409', 'PUBLICATION_BUILD_IN_PROGRESS', 'dos compiladores no pueden reclamar la misma versión');
select is((select payload->>'snapshotHash' from build), (select encode(extensions.digest(
  convert_to(payload->>'serialized', 'UTF8'), 'sha256'), 'hex') from build), 'los bytes congelados conservan su hash');
select throws_ok($$select local_finish_publication((select id from frozen), repeat('0',64), (select id from worker))$$,
  'PT409', 'PUBLICATION_MISMATCH', 'un manifiesto ajeno no activa la versión');
select local_finish_publication((select id from frozen), (select payload->>'snapshotHash' from build), (select id from worker));
select ok((select ever_published and slug like 'completo-publicacion-tap-%' from products where id = (select id from fixture)),
  'activar fija el slug congelado aunque el borrador haya cambiado');
select is(cardinality(local_claim_image_cleanup()), 0, 'la cola protege la foto referenciada por la versión activa');

set local role authenticated;
select is(admin_list_products('Nombre guardado',1,null,'agotado')#>>'{items,0,pending}', 'true', 'una edición posterior sigue pendiente');
select is(admin_publication_status(true)#>>'{review,1,result}', 'blocked', 'editar un publicado y dejarlo inválido bloquea');
select throws_ok($$select admin_freeze_publication(gen_random_uuid(), (admin_publication_status()->>'draftRevision')::bigint)$$,
  '22023', 'PUBLICATION_INVALID_PRODUCTS', 'el bloqueo se aplica en servidor');
select admin_set_variant_availability((select id from variants where product_id = (select id from fixture)), true, 1);
select is(catalog_local_visibility()#>>'{productIds,0}', (select id::text from fixture), 'la disponibilidad operativa se aplica a la versión activa');
select admin_set_product_hidden((select id from fixture), true, 1);
select is(catalog_local_visibility()->'productIds', '[]'::jsonb, 'retirar oculta de inmediato');
select admin_freeze_publication(gen_random_uuid(), (admin_publication_status()->>'draftRevision')::bigint);
select throws_ok($$select admin_delete_product((select id from fixture), 3)$$,
  'PT409', 'PRODUCT_IN_PENDING_PUBLICATION', 'también se protege la ficha de retirado de una versión congelada');
reset role;
truncate build;
insert into build select local_begin_publication((select id from worker));
select local_finish_publication((select (payload->>'releaseId')::uuid from build), (select payload->>'snapshotHash' from build), (select id from worker));
set constraints queue_removed_product_image immediate;
select is(cardinality(local_claim_image_cleanup()), 2, 'una ficha retirada permite reclamar ambas fotos que ya no usa ningún borrador');
select is(local_finish_image_cleanup(local_claim_image_cleanup()), 2, 'conserva las entradas hasta que Storage confirme que ya no existen');
select is(local_begin_publication((select id from worker))->>'pending', 'false', 'el comando puede recuperar el snapshot activo si faltan las fichas');

set local role authenticated;
select admin_save_product('Nuevo para probar fallos', null, 'unisex', null, '{}');
select admin_freeze_publication(gen_random_uuid(), (admin_publication_status()->>'draftRevision')::bigint);
reset role;
create temp table last_active as select catalog_settings()->>'releaseId' id;
truncate build;
insert into build select local_begin_publication((select id from worker));
select local_finish_publication((select (payload->>'releaseId')::uuid from build), (select payload->>'snapshotHash' from build),
  (select id from worker), 'Falló la generación o instalación de las fichas.');
select is(catalog_settings()->>'releaseId', (select id from last_active), 'el intento fallido conserva la publicación activa');
set local role authenticated;
select is(admin_publication_status()->'pending', 'null'::jsonb, 'el fallo libera la publicación pendiente');
select is(admin_publication_status()->>'lastError', 'Falló la generación o instalación de las fichas.', 'el panel recibe el diagnóstico del fallo');
select lives_ok($$select admin_delete_product((select id from fixture), 3)$$, 'se puede eliminar un producto retirado tras completar la publicación');
select admin_freeze_publication(gen_random_uuid(), (admin_publication_status()->>'draftRevision')::bigint);
reset role;
truncate build;
insert into build select local_begin_publication((select id from worker));
select is((select jsonb_array_length((payload->>'serialized')::jsonb->'tombstones') from build), 0,
  'la compilación nueva prescinde de la ruta del producto eliminado');
select local_finish_publication((select (payload->>'releaseId')::uuid from build), (select payload->>'snapshotHash' from build), (select id from worker));
select is(catalog_product('completo-publicacion-tap-' || (select id from fixture))->>'code', 'NOT_FOUND',
  'la ficha desaparece al activar la publicación nueva');

select * from finish();
rollback;
