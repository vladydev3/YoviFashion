begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(32);

delete from private.admin_account where singleton;
insert into auth.users (id, email) values ('bb82ff4e-8991-4f9d-8eb3-91e406d0a662', 'administracion-pruebas@example.test');
insert into private.admin_account (user_id) values ('bb82ff4e-8991-4f9d-8eb3-91e406d0a662');

set local role anon;
select throws_ok('select * from public.variants', '42501', 'permission denied for table variants', 'anon no lee variantes de borrador');
select ok(not has_function_privilege('public.admin_product_operations(uuid)', 'EXECUTE'), 'anon no accede a estados ni historiales administrativos');
select ok(not has_function_privilege('public.admin_queue_image_cleanup(uuid,text[])', 'EXECUTE'), 'anon no puede registrar limpiezas');
reset role;

set local request.jwt.claim.sub = '2b9b2c47-8049-45d9-ae3c-9a5adfe826f3';
set local role authenticated;
select throws_ok(
  $$ select admin_set_product_hidden('2b9b2c47-8049-45d9-ae3c-9a5adfe826f3', true, 1) $$,
  '42501', 'FORBIDDEN', 'otra cuenta no puede retirar productos'
);
reset role;

set local request.jwt.claim.sub = 'bb82ff4e-8991-4f9d-8eb3-91e406d0a662';
set local role authenticated;
create temp table product_test as
select (admin_save_product('Producto de variantes pgTAP', 'Descripción', 'unisex', 1299,
  array[(select id from public.categories where slug='pantalones')])).id;
create temp table original_variant as select id from public.variants where product_id = (select id from product_test);
select ok((select size is null and color is null from public.variants where id = (select id from original_variant)),
  'un borrador sin atributos tiene una variante técnica');
select is(admin_set_variant_availability((select id from original_variant), true, 1), 2::bigint, 'disponibilidad inmediata y versionada');
select throws_ok(
  $$ select admin_set_variant_availability((select id from original_variant), false, 1) $$,
  'PT409', 'EDIT_CONFLICT', 'evita sobrescribir un cambio operativo');
select is((select revision from public.products where id = (select id from product_test)), 1::bigint, 'la disponibilidad no incrementa la revisión del borrador');

select throws_ok($$
  select admin_save_product('Duplicado', null,'unisex',1,'{}',(select id from product_test),1,
    'size','[{"size":" Ｍ "},{"size":"m"}]');
$$, '22023','INVALID_VARIANTS','impide combinaciones equivalentes incluso por RPC');
select is((select name from public.products where id = (select id from product_test)), 'Producto de variantes pgTAP', 'la validación hace rollback también del nombre');
select is((admin_save_product('Producto de variantes pgTAP','Descripción','unisex',1299,
  array[(select id from public.categories where slug='pantalones')],(select id from product_test),1,
  'size_color','[{"size":" Ｍ ","color":" Azul   claro "}]')).variant_mode, 'size_color','cambia el modo de atributos');
select is((select size || ' ' || color from public.variants where product_id = (select id from product_test) and not is_retired),
  'M Azul claro','el servidor guarda atributos normalizados');
select is((admin_product_operations((select id from product_test))->'variants'->1->>'available')::boolean, true, 'un cambio estructural no agota la combinación histórica');
select is((admin_product_operations((select id from product_test))->'variants'->0->>'available')::boolean, false, 'una combinación nueva empieza agotada');
select is((admin_save_product('Producto de variantes pgTAP','Descripción','unisex',1299,
  array[(select id from public.categories where slug='pantalones')],(select id from product_test),2,
  'none','[{}]')).revision, 3::bigint, 'restaura el modo anterior');
select is((select id from public.variants where product_id = (select id from product_test) and not is_retired),
  (select id from original_variant), 'restaurar reutiliza el UUID histórico');
reset role;
select is((select jsonb_array_length(payload->'variants') from private.publication_products where id = (select id from product_test)),
  1, 'la siguiente publicación incluye una sola variante sin atributos');
select ok((select payload#>>'{variants,0,size}' is null and payload#>>'{variants,0,color}' is null
  from private.publication_products where id = (select id from product_test)), 'la publicación no conserva los atributos anteriores');
set local role authenticated;
select is(admin_set_product_hidden((select id from product_test), true, 1), 2::bigint, 'retirar guarda un estado operativo');
select is((admin_list_products('Producto de variantes pgTAP',1,true)->>'total')::integer, 1, 'el filtro encuentra el producto retirado');
select is(admin_set_product_hidden((select id from product_test), false, 2), 3::bigint, 'se puede restablecer el producto');
select throws_ok($$
  select admin_save_product('Producto de variantes pgTAP','Descripción','unisex',1299,
    array[(select id from public.categories where slug='pantalones')],(select id from product_test),3,null,null,
    '[{"id":"bb82ff4e-8991-4f9d-8eb3-91e406d0a666","detail_width":100,"detail_height":100,"detail_bytes":99,"thumb_width":90,"thumb_height":90,"thumb_bytes":88}]');
$$, '22023','INVALID_IMAGES','no vincula una foto si faltan sus dos objetos en Storage');
select throws_ok($$
  select admin_queue_image_cleanup((select id from product_test), array['otra-carpeta/detail.webp']);
$$, '22023','INVALID_IMAGES','la limpieza solo admite rutas del producto indicado');
select lives_ok($$
  select admin_queue_image_cleanup((select id from product_test),
    array[(select id from product_test) || '/bb82ff4e-8991-4f9d-8eb3-91e406d0a666/detail.webp']);
$$, 'se puede registrar una subida pendiente de limpieza');

select throws_ok($$ select admin_save_category('RóPA',null,0,true) $$, '22023','DUPLICATE_CATEGORY','no admite nombres equivalentes en una rama');
select throws_ok($$
  select admin_save_category('Ropa',null,1,false,id,revision) from public.categories where slug='ropa';
$$, '22023','CATEGORY_HAS_CHILDREN','retirar un padre exige resolver subcategorías activas');
select throws_ok($$
  select admin_save_category('Tercer nivel',id,0,true) from public.categories where slug='pantalones';
$$, '22023','INVALID_PARENT','la jerarquía admite hasta dos niveles');
select is((admin_save_category('Subcategoría pgTAP',(select id from public.categories where slug='ropa'),8,true)).position,
  8,'permite crear una subcategoría en la posición indicada');
select is((admin_save_category('Subcategoría pgTAP',parent_id,position,false,id,revision)).is_active,
  false,'permite retirar una categoría sin productos que dependan de ella')
from public.categories where name = 'Subcategoría pgTAP';
select throws_ok($$
  select admin_save_business('{"opening_status":"weekly_schedule","schedule":[{"opens":"21:00","closes":"06:00"},null,null,null,null,null,null]}', 1);
$$, '22023','INVALID_SCHEDULE','rechaza horarios que cruzan medianoche');
select throws_ok($$
  select admin_save_business('{"map_embed_url":"https://www.google.com@otro.example/maps/embed?pb=1","opening_status":"closed_temporarily","schedule":[null,null,null,null,null,null,null]}', 1);
$$, '22023','INVALID_BUSINESS_URL','el servidor rechaza URL con credenciales u origen distinto');
select is((admin_save_business(
  '{"name":"Nombre de prueba pgTAP","whatsapp_number":"+53 (555) 555-55","opening_status":"weekly_schedule","schedule":[{"opens":"08:00","closes":"16:00"},null,null,null,null,null,null]}',
  (select revision from public.business_settings where id=1))).whatsapp_number, '5355555555','normaliza el contacto del borrador');

select * from finish();
rollback;
