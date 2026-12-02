import { z } from 'zod';
import { adminClient, cloudflare, constantTimeEqual, deploymentCandidates, fail, pagesUrl, responseHeaders } from '../_shared/pages-publication.ts';

const inputSchema = z.object({ releaseId: z.uuid() });

async function servingManifest() {
  const site = Deno.env.get('APP_SITE_URL');
  if (!site) throw new Error('PUBLICATION_NOT_CONFIGURED');
  const response = await fetch(new URL('/publication.json', site), {
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return null;
  return await response.json().catch(() => null);
}

async function cleanUnusedImages(service: ReturnType<typeof adminClient>) {
  for (;;) {
    const { data: paths, error } = await service.rpc('local_claim_image_cleanup');
    if (error) throw error;
    if (!paths?.length) return;
    const { error: removeError } = await service.storage.from('product-images').remove(paths);
    if (removeError) throw removeError;
    const { data: remaining, error: finishError } = await service.rpc('local_finish_image_cleanup', { p_paths: paths });
    if (finishError || remaining !== 0) throw finishError ?? new Error('IMAGE_CLEANUP_PENDING');
  }
}

async function reconcile(releaseId: string) {
  const service = adminClient();
  const { data: attempt, error } = await service.rpc('admin_pages_publication_attempt', { p_release_id: releaseId });
  if (error || !attempt) throw new Error('PUBLICATION_STATUS_FAILED');
  if (attempt.status === 'active' || attempt.status === 'failed' || attempt.status === 'superseded') return attempt.status;

  let deployment = attempt.deploymentId;
  if (!deployment) {
    const matches = await deploymentCandidates(releaseId, attempt.requestedAt);
    if (matches.length !== 1) {
      await service.rpc('admin_mark_pages_publication', {
        p_release_id: releaseId, p_state: 'needs_attention', p_error: 'No se pudo identificar un único despliegue de Cloudflare.',
      });
      await service.rpc('admin_schedule_pages_reconcile', { p_release_id: releaseId, p_resume: false });
      return 'needs_attention';
    }
    const candidate = matches[0];
    const { error: recordError } = await service.rpc('admin_record_pages_deployment', {
      p_release_id: releaseId, p_deployment_id: candidate.id, p_deployment_url: pagesUrl(candidate.url),
    });
    if (recordError) throw new Error('PUBLICATION_RECORD_FAILED');
    deployment = candidate.id;
  }

  const { response, body } = await cloudflare('/deployments/' + encodeURIComponent(deployment));
  const result = body?.result;
  if (!response.ok || !body?.success || !result || result.id !== deployment) throw new Error('CLOUDFLARE_STATUS_FAILED');
  const stage = result.latest_stage;
  if (stage?.name !== 'deploy' || !['success', 'failure', 'canceled', 'skipped'].includes(stage.status)) return 'building';

  let manifest;
  try { manifest = await servingManifest(); } catch { return 'building'; }
  if (manifest?.releaseId === releaseId && manifest?.snapshotHash === attempt.snapshotHash) {
    const { error: activateError } = await service.rpc('admin_activate_pages_publication', {
      p_release_id: releaseId, p_snapshot_hash: attempt.snapshotHash, p_deployment_id: deployment,
    });
    if (activateError) throw new Error('PUBLICATION_ACTIVATION_FAILED');
    await cleanUnusedImages(service).catch(() => console.error('La publicación quedó activa; la limpieza de fotos requiere reintento.'));
    return 'active';
  }
  if (['failure', 'canceled', 'skipped'].includes(stage.status)) {
    await service.rpc('admin_mark_pages_publication', {
      p_release_id: releaseId, p_state: 'failed', p_error: 'Cloudflare no pudo completar el despliegue.',
    });
    return 'failed';
  }
  return 'building';
}

Deno.serve(async (request) => {
  const headers = responseHeaders(request, 'POST');
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return fail(405, 'METHOD_NOT_ALLOWED', 'Método no permitido.', headers);
  const expected = Deno.env.get('RECONCILE_TOKEN');
  const supplied = request.headers.get('x-reconcile-token') ?? '';
  if (!expected || !constantTimeEqual(expected, supplied)) return fail(403, 'FORBIDDEN', 'Solicitud no permitida.', headers);
  const input = inputSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return fail(400, 'INVALID_INPUT', 'Solicitud de publicación no válida.', headers);
  try {
    const status = await reconcile(input.data.releaseId);
    return Response.json({ releaseId: input.data.releaseId, status }, { headers });
  } catch {
    return fail(503, 'RECONCILIATION_UNAVAILABLE', 'La publicación sigue pendiente de comprobación.', headers);
  }
});
