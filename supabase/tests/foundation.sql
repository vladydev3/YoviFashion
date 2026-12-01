begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(17);

select is((select count(*) from public.categories where slug in (
  'zapatos', 'ropa', 'accesorios', 'perfumes', 'deportivos', 'casuales', 'sandalias',
  'camisetas-pullovers', 'pantalones', 'shorts', 'bolsos', 'gorras'
)), 12::bigint, 'se crean las categorías iniciales');
delete from public.business_settings where id = 1;
insert into public.business_settings(id) values (1);
select is((select opening_status from public.business_settings where id = 1), 'closed_temporarily', 'la tienda empieza cerrada');
select has_table('public', 'products', 'existe la tabla de borradores');

create temp table expected_revision as select draft_revision + 2 as revision from private.site_state where singleton;
delete from private.admin_account where singleton;
insert into auth.users (id, email) values
  ('ae0d4374-dc45-45f7-b462-ff7daf069843', 'autorizado@example.test'),
  ('4516bc3a-fb89-4473-873f-8381af72f7fb', 'sin-permiso@example.test');
insert into private.admin_account (user_id) values ('ae0d4374-dc45-45f7-b462-ff7daf069843');
update private.site_state set active_release_id = null where singleton;

set local role anon;
select is((public.catalog_settings()->>'setupMode')::boolean, true, 'el catálogo público está en preparación');
select throws_ok('select * from public.products', '42501', 'permission denied for table products', 'anon no lee borradores');
select ok(not has_function_privilege('public.admin_install_account(uuid)', 'EXECUTE'), 'anon no puede aprovisionar usuarios');
reset role;

set local request.jwt.claim.sub = 'ae0d4374-dc45-45f7-b462-ff7daf069843';
set local role authenticated;
select ok(public.admin_has_access(), 'solo la cuenta autorizada obtiene acceso');
select is(
  (public.admin_save_product('  Pantalón  ', null, 'unisex', null, '{}'::uuid[])).name,
  'Pantalón',
  'el administrador puede guardar un borrador con solo el nombre'
);
select ok((select slug like 'pantalon-%' from public.products where name = 'Pantalón'), 'el slug normaliza acentos');
select is(
  (public.admin_save_product(
    'Pantalón de prueba', 'Descripción', 'unisex', 1299, array[(select id from public.categories where slug = 'pantalones')],
    (select id from public.products where name = 'Pantalón'), 1
  )).revision,
  2::bigint,
  'la edición incrementa revisión y guarda sus categorías'
);
select is(
  (select count(*) from public.product_categories where product_id = (select id from public.products where name = 'Pantalón de prueba')),
  1::bigint,
  'la relación queda guardada'
);
select throws_ok(
  $$ select public.admin_save_product('Sobrescritura', null, 'unisex', 1, '{}',
       (select id from public.products where name = 'Pantalón de prueba'), 1) $$,
  'PT409', 'EDIT_CONFLICT', 'se rechaza una actualización con revisión obsoleta'
);
select is((select price_cents from public.products where name = 'Pantalón de prueba'), 1299, 'el conflicto conserva el borrador actual');
select throws_ok(
  $$ select public.admin_save_product('Precio inválido', null, 'unisex', 0, '{}') $$,
  '22023', 'INVALID_INPUT', 'el servidor también valida el precio'
);
reset role;

set local request.jwt.claim.sub = '4516bc3a-fb89-4473-873f-8381af72f7fb';
set local role authenticated;
select is((select count(*) from public.products), 0::bigint, 'otra sesión autenticada no puede leer el borrador');
select throws_ok(
  $$ select public.admin_save_product('Sin permiso', null, 'unisex', null, '{}') $$,
  '42501', 'FORBIDDEN', 'otra cuenta no puede escribir ni por RPC'
);
reset role;

select is((select draft_revision from private.site_state where singleton), (select revision from expected_revision), 'solo dos guardados incrementaron la revisión global');
select * from finish();
rollback;
