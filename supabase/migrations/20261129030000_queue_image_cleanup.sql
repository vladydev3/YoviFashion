create table private.product_image_cleanup (
  path text primary key,
  created_at timestamptz not null default now()
);

create function private.queue_removed_product_image()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.product_images where detail_path = old.detail_path) then
    insert into private.product_image_cleanup (path) values (old.detail_path), (old.thumb_path)
    on conflict do nothing;
  end if;
  return null;
end;
$$;
revoke all on function private.queue_removed_product_image() from public, anon, authenticated;

create constraint trigger queue_removed_product_image
after delete on public.product_images deferrable initially deferred
for each row execute function private.queue_removed_product_image();

create function public.admin_queue_image_cleanup(p_product_id uuid, p_paths text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise insufficient_privilege using message = 'FORBIDDEN'; end if;
  if p_product_id is null or p_paths is null or cardinality(p_paths) > 6 or exists (
    select 1 from unnest(p_paths) path where path is null or path !~
      ('^' || p_product_id || '/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/(detail|thumb)\.webp$')
  ) then
    raise invalid_parameter_value using message = 'INVALID_IMAGES';
  end if;
  insert into private.product_image_cleanup(path) select unnest(p_paths) on conflict do nothing;
end;
$$;
revoke all on function public.admin_queue_image_cleanup(uuid, text[]) from public, anon, authenticated;
grant execute on function public.admin_queue_image_cleanup(uuid, text[]) to authenticated;
