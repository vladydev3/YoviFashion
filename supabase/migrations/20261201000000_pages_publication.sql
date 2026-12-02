create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
create extension if not exists supabase_vault with schema vault;

alter table private.catalog_releases
  drop constraint catalog_releases_status_check,
  add constraint catalog_releases_status_check
    check (status in ('queued', 'building', 'needs_attention', 'active', 'superseded', 'failed')),
  add column requested_at timestamptz,
  add column deployment_id text,
  add column deployment_url text,
  add column deployment_request_started boolean not null default false,
  add column reconcile_attempts integer not null default 0,
  add column reconcile_limit integer not null default 60,
  add column cron_job_id bigint;

create function public.admin_begin_pages_publication(p_request_id uuid, p_expected_revision bigint)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  release_id uuid;
begin
  release_id := public.admin_freeze_publication(p_request_id, p_expected_revision);
  update private.catalog_releases set requested_at = coalesce(requested_at, clock_timestamp()) where id = release_id;
  return release_id;
end;
$$;

create function public.admin_claim_pages_deployment(p_release_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  affected integer;
begin
  update private.catalog_releases release set deployment_request_started = true
  from private.site_state state
  where state.singleton and state.pending_release_id = release.id and release.id = p_release_id
    and release.status = 'queued' and release.deployment_id is null and not release.deployment_request_started;
  get diagnostics affected = row_count;
  return affected > 0;
end;
$$;

create function public.admin_pages_publication_attempt(p_release_id uuid)
returns jsonb language sql security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'status', status, 'deploymentId', deployment_id,
    'deploymentUrl', deployment_url, 'snapshotHash', snapshot_hash, 'requestedAt', requested_at,
    'reconcileAttempts', reconcile_attempts, 'deploymentRequestStarted', deployment_request_started)
  from private.catalog_releases where id = p_release_id;
$$;

create function public.admin_record_pages_deployment(p_release_id uuid, p_deployment_id text, p_deployment_url text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_release_id is null or p_deployment_id is null or p_deployment_id = '' or p_deployment_url is null
    or p_deployment_url !~ '^https://([a-z0-9-]+\.)+pages\.dev/?$' then
    raise invalid_parameter_value using message = 'INVALID_INPUT';
  end if;
  update private.catalog_releases release
    set deployment_id = p_deployment_id, deployment_url = rtrim(p_deployment_url, '/'), status = 'building'
  from private.site_state state
  where state.singleton and state.pending_release_id = release.id and release.id = p_release_id
    and release.status in ('queued', 'building', 'needs_attention')
    and (release.deployment_id is null or release.deployment_id = p_deployment_id);
  if not found then raise exception using errcode = 'PT409', message = 'PUBLICATION_MISMATCH'; end if;
end;
$$;

create function public.admin_mark_pages_publication(p_release_id uuid, p_state text, p_error text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_state not in ('needs_attention', 'failed') then raise invalid_parameter_value using message = 'INVALID_INPUT'; end if;
  update private.catalog_releases release
    set status = p_state,
        error = left(coalesce(p_error, 'No se pudo confirmar el despliegue.'), 200),
        snapshot = case when p_state = 'failed' then null else snapshot end,
        product_revisions = case when p_state = 'failed' then null else product_revisions end
  from private.site_state state
  where state.singleton and state.pending_release_id = release.id and release.id = p_release_id
    and release.status not in ('active', 'failed', 'superseded');
  if not found then raise exception using errcode = 'PT409', message = 'PUBLICATION_MISMATCH'; end if;
  if p_state = 'failed' then
    update private.site_state set pending_release_id = null where singleton and pending_release_id = p_release_id;
  end if;
  if p_state = 'failed' and exists (select from cron.job where jobname = 'catalog-publication-' || p_release_id::text) then
    perform cron.unschedule('catalog-publication-' || p_release_id::text);
  end if;
end;
$$;

create function public.admin_build_pages_snapshot(p_pages_url text, p_branch text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  result jsonb;
begin
  if p_branch is distinct from 'main' or p_pages_url !~ '^https://([a-z0-9-]+\.)+pages\.dev/?$' then
    raise insufficient_privilege using message = 'FORBIDDEN';
  end if;
  select jsonb_build_object('releaseId', release.id, 'snapshotHash', release.snapshot_hash,
      'serialized', release.snapshot::text)
    into result
  from private.site_state state
  join private.catalog_releases release on release.id = state.pending_release_id
  where state.singleton and release.status in ('queued', 'building', 'needs_attention')
    and release.deployment_url = rtrim(p_pages_url, '/')
    and release.deployment_id is not null;
  if result is null then raise exception using errcode = 'PT409', message = 'SNAPSHOT_NOT_FOUND'; end if;
  return result;
end;
$$;

create function public.admin_activate_pages_publication(p_release_id uuid, p_snapshot_hash text, p_deployment_id text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  state private.site_state;
  candidate private.catalog_releases;
begin
  lock table public.products in exclusive mode;
  select * into state from private.site_state where singleton for update;
  select * into candidate from private.catalog_releases where id = p_release_id;
  if state.active_release_id = p_release_id and candidate.snapshot_hash = p_snapshot_hash then return; end if;
  if state.pending_release_id is distinct from p_release_id or candidate.status not in ('building', 'needs_attention')
    or candidate.snapshot_hash is distinct from p_snapshot_hash
    or candidate.deployment_id is distinct from p_deployment_id then
    raise exception using errcode = 'PT409', message = 'PUBLICATION_MISMATCH';
  end if;
  update public.products product set ever_published = true, slug = frozen->>'slug'
  from jsonb_array_elements(candidate.snapshot->'products') frozen
  where product.id = (frozen->>'id')::uuid and not product.ever_published;
  update private.catalog_releases set status = 'superseded', snapshot = null, product_revisions = null
    where id = state.active_release_id;
  update private.catalog_releases set status = 'active', activated_at = clock_timestamp(), error = null
    where id = p_release_id;
  update private.site_state set active_release_id = p_release_id, pending_release_id = null where singleton;
  if exists (select from cron.job where jobname = 'catalog-publication-' || p_release_id::text) then
    perform cron.unschedule('catalog-publication-' || p_release_id::text);
  end if;
end;
$$;

create function private.dispatch_pages_reconcile(p_release_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  state private.catalog_releases;
  function_url text;
  token text;
  api_key text;
begin
  select * into state from private.catalog_releases where id = p_release_id;
  if not found or state.status not in ('building', 'needs_attention') then return; end if;
  if state.reconcile_attempts >= state.reconcile_limit then
    update private.catalog_releases set status = 'needs_attention', error = 'Se agotaron las comprobaciones automáticas.'
      where id = p_release_id and status <> 'active';
    if state.cron_job_id is not null then perform cron.unschedule(state.cron_job_id); end if;
    return;
  end if;
  select decrypted_secret into function_url from vault.decrypted_secrets where name = 'publish_status_url';
  select decrypted_secret into token from vault.decrypted_secrets where name = 'RECONCILE_TOKEN';
  select decrypted_secret into api_key from vault.decrypted_secrets where name = 'publishable_key';
  if function_url is null or token is null or api_key is null then
    update private.catalog_releases set status = 'needs_attention', error = 'Falta configurar el seguimiento seguro de publicación.'
      where id = p_release_id;
    if state.cron_job_id is not null then perform cron.unschedule(state.cron_job_id); end if;
    return;
  end if;
  update private.catalog_releases set reconcile_attempts = reconcile_attempts + 1 where id = p_release_id;
  perform net.http_post(
    url := function_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', api_key, 'x-reconcile-token', token),
    body := jsonb_build_object('releaseId', p_release_id)
  );
end;
$$;

create function public.admin_schedule_pages_reconcile(p_release_id uuid, p_resume boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  state private.catalog_releases;
  name text := 'catalog-publication-' || p_release_id::text;
  job bigint;
begin
  if not private.is_admin() and coalesce(auth.role(), '') <> 'service_role' then
    raise insufficient_privilege using message = 'FORBIDDEN';
  end if;
  select * into state from private.catalog_releases where id = p_release_id for update;
  if state.id is null or state.status not in ('building', 'needs_attention') then
    raise exception using errcode = 'PT409', message = 'PUBLICATION_MISMATCH';
  end if;
  if p_resume then
    if state.status <> 'needs_attention' then raise exception using errcode = 'PT409', message = 'PUBLICATION_MISMATCH'; end if;
    update private.catalog_releases set status = 'building', error = null,
      reconcile_limit = reconcile_limit + 60 where id = p_release_id;
  elsif state.cron_job_id is not null then
    return;
  end if;
  select jobid into job from cron.job where jobname = name;
  if job is null then
    job := cron.schedule(name, '* * * * *', format('select private.dispatch_pages_reconcile(%L::uuid)', p_release_id));
  end if;
  update private.catalog_releases set cron_job_id = job where id = p_release_id;
end;
$$;

create or replace function public.admin_publication_status(p_review boolean default false)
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

revoke all on function private.dispatch_pages_reconcile(uuid) from public, anon, authenticated;
revoke all on function public.admin_begin_pages_publication(uuid, bigint),
  public.admin_claim_pages_deployment(uuid), public.admin_pages_publication_attempt(uuid),
  public.admin_record_pages_deployment(uuid, text, text), public.admin_mark_pages_publication(uuid, text, text),
  public.admin_build_pages_snapshot(text, text), public.admin_activate_pages_publication(uuid, text, text),
  public.admin_schedule_pages_reconcile(uuid, boolean) from public, anon, authenticated;
grant execute on function public.admin_begin_pages_publication(uuid, bigint) to authenticated;
grant execute on function public.admin_claim_pages_deployment(uuid), public.admin_pages_publication_attempt(uuid),
  public.admin_record_pages_deployment(uuid, text, text),
  public.admin_mark_pages_publication(uuid, text, text), public.admin_build_pages_snapshot(text, text),
  public.admin_activate_pages_publication(uuid, text, text), public.admin_schedule_pages_reconcile(uuid, boolean)
  to service_role;

