insert into public.business_settings (id) values (1) on conflict do nothing;

insert into public.categories (name, slug, position)
values ('Zapatos', 'zapatos', 0), ('Ropa', 'ropa', 1),
       ('Accesorios', 'accesorios', 2), ('Perfumes', 'perfumes', 3)
on conflict (slug) do nothing;

insert into public.categories (parent_id, name, slug, position)
select parent.id, child.name, child.slug, child.position
from (values
  ('zapatos', 'Deportivos', 'deportivos', 0),
  ('zapatos', 'Casuales', 'casuales', 1),
  ('zapatos', 'Sandalias', 'sandalias', 2),
  ('ropa', 'Camisetas / Pullovers', 'camisetas-pullovers', 0),
  ('ropa', 'Pantalones', 'pantalones', 1),
  ('ropa', 'Shorts', 'shorts', 2),
  ('accesorios', 'Gorras', 'gorras', 0),
  ('accesorios', 'Bolsos', 'bolsos', 1)
) as child (parent_slug, name, slug, position)
join public.categories as parent on parent.slug = child.parent_slug
on conflict (slug) do nothing;
