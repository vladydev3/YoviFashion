import { z } from 'zod';
import { adminClient, cloudflare, deploymentCandidates, deploymentId, deploymentMarker, fail, latestProductionCommit, pagesUrl, requireAdmin, responseHeaders, userClient } from '../_shared/pages-publication.ts';

const inputSchema = z.object({ requestId: z.uuid(), expectedRevision: z.number().int().positive() });

Deno.serve(async (request) => {
  const headers = responseHeaders(request, 'POST');
  const origin = request.headers.get('origin');
  if (origin && !headers.has('Access-Control-Allow-Origin')) return fail(403, 'FORBIDDEN', 'Solicitud no permitida.', headers);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return fail(405, 'METHOD_NOT_ALLOWED', 'Método no permitido.', headers);
  if (!await requireAdmin(request)) return fail(403, 'FORBIDDEN', 'No tienes permiso para publicar.', headers);
  const input = inputSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return fail(400, 'INVALID_INPUT', 'Revisa los datos de publicación.', headers);

  try {
    const user = userClient(request)!;
    const { data: releaseId, error: freezeError } = await user.rpc('admin_begin_pages_publication', {
      p_request_id: input.data.requestId, p_expected_revision: input.data.expectedRevision,
    });
    if (freezeError || !z.uuid().safeParse(releaseId).success) {
      if (freezeError?.message === 'PUBLICATION_INVALID_PRODUCTS') return fail(422, 'INVALID_PRODUCTS', 'Corrige los productos publicados que bloquean esta versión.', headers);
      if (freezeError?.message === 'PUBLICATION_TOO_LARGE') return fail(422, 'PUBLICATION_TOO_LARGE', 'La versión supera el límite permitido.', headers);
      if (freezeError?.code === 'PT409') return fail(409, freezeError.message, 'La publicación cambió. Actualiza la revisión e inténtalo de nuevo.', headers);
      throw new Error('PUBLICATION_START_FAILED');
    }

    const service = adminClient();
    const readAttempt = async () => {
      const { data, error } = await service.rpc('admin_pages_publication_attempt', { p_release_id: releaseId });
      if (error || !data) throw new Error('PUBLICATION_STATUS_FAILED');
      return data as { id: string; status: string; deploymentId: string | null; deploymentUrl: string | null; requestedAt: string; deploymentRequestStarted: boolean };
    };
    let attempt = await readAttempt();
    if (!attempt.deploymentId && attempt.status === 'queued' && !attempt.deploymentRequestStarted) {
      const commit = await latestProductionCommit();
      if (!commit) {
        await service.rpc('admin_mark_pages_publication', { p_release_id: releaseId, p_state: 'failed', p_error: 'No se encontró una compilación de main para fijar el código.' });
        return Response.json({ releaseId, status: 'failed' }, { status: 422, headers });
      }
      const { data: claimed, error: claimError } = await service.rpc('admin_claim_pages_deployment', { p_release_id: releaseId });
      if (claimError) throw new Error('PUBLICATION_CLAIM_FAILED');
      if (claimed) {
        const form = new FormData();
        form.set('branch', 'main');
        form.set('commit_hash', commit);
        form.set('commit_dirty', 'false');
        form.set('commit_message', deploymentMarker(releaseId));
        try {
          const { response, body } = await cloudflare('/deployments', { method: 'POST', body: form });
          const result = body?.result;
          if (response.ok && body?.success && deploymentId(result?.id) && pagesUrl(result?.url)) {
            const { error } = await service.rpc('admin_record_pages_deployment', {
              p_release_id: releaseId, p_deployment_id: result.id, p_deployment_url: pagesUrl(result.url),
            });
            if (error) throw new Error('PUBLICATION_RECORD_FAILED');
            const { error: scheduleError } = await service.rpc('admin_schedule_pages_reconcile', { p_release_id: releaseId, p_resume: false });
            if (scheduleError) {
              await service.rpc('admin_mark_pages_publication', { p_release_id: releaseId, p_state: 'needs_attention', p_error: 'No se pudo iniciar el seguimiento automático.' });
            }
          } else if (response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429) {
            await service.rpc('admin_mark_pages_publication', { p_release_id: releaseId, p_state: 'failed', p_error: 'Cloudflare rechazó la solicitud de despliegue.' });
            return Response.json({ releaseId, status: 'failed' }, { status: 422, headers });
          } else {
            await service.rpc('admin_mark_pages_publication', { p_release_id: releaseId, p_state: 'needs_attention', p_error: 'No se pudo confirmar si Cloudflare recibió la solicitud.' });
            await service.rpc('admin_schedule_pages_reconcile', { p_release_id: releaseId, p_resume: false });
          }
        } catch {
          // Never repeat a request whose outcome is unknown; reconciliation searches by its release marker.
          await service.rpc('admin_mark_pages_publication', { p_release_id: releaseId, p_state: 'needs_attention', p_error: 'No se pudo confirmar si Cloudflare recibió la solicitud.' });
          await service.rpc('admin_schedule_pages_reconcile', { p_release_id: releaseId, p_resume: false });
        }
      }
      attempt = await readAttempt();
    }

    if (!attempt.deploymentId && attempt.deploymentRequestStarted && attempt.status === 'queued') {
      try {
        const matches = await deploymentCandidates(releaseId, attempt.requestedAt);
        if (matches.length === 1) {
          const match = matches[0];
          const { error } = await service.rpc('admin_record_pages_deployment', {
            p_release_id: releaseId, p_deployment_id: match.id, p_deployment_url: pagesUrl(match.url),
          });
          if (error) throw new Error('PUBLICATION_RECORD_FAILED');
          await service.rpc('admin_schedule_pages_reconcile', { p_release_id: releaseId, p_resume: false });
        } else {
          await service.rpc('admin_mark_pages_publication', { p_release_id: releaseId, p_state: 'needs_attention', p_error: 'No se pudo identificar un único despliegue de Cloudflare.' });
          await service.rpc('admin_schedule_pages_reconcile', { p_release_id: releaseId, p_resume: false });
        }
      } catch {
        await service.rpc('admin_mark_pages_publication', { p_release_id: releaseId, p_state: 'needs_attention', p_error: 'No se pudo conciliar la solicitud con Cloudflare.' });
        await service.rpc('admin_schedule_pages_reconcile', { p_release_id: releaseId, p_resume: false });
      }
    }
    attempt = await readAttempt();
    return Response.json({ releaseId, status: attempt.status }, { status: 202, headers });
  } catch {
    return fail(503, 'PUBLICATION_UNAVAILABLE', 'No pudimos iniciar la publicación. Comprueba el estado antes de volver a intentarlo.', headers);
  }
});
