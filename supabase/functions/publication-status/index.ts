import { z } from 'zod';
import { adminClient, constantTimeEqual, fail, requireAdmin, responseHeaders, userClient } from '../_shared/pages-publication.ts';

const bodySchema = z.object({ resume: z.boolean().optional() }).strict();

Deno.serve(async (request) => {
  const headers = responseHeaders(request, 'GET, POST');
  const origin = request.headers.get('origin');
  if (origin && !headers.has('Access-Control-Allow-Origin')) return fail(403, 'FORBIDDEN', 'Solicitud no permitida.', headers);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (!['GET', 'POST'].includes(request.method)) return fail(405, 'METHOD_NOT_ALLOWED', 'Método no permitido.', headers);
  const reconcileToken = Deno.env.get('RECONCILE_TOKEN');
  const suppliedToken = request.headers.get('x-reconcile-token') ?? '';
  if (reconcileToken && constantTimeEqual(reconcileToken, suppliedToken)) {
    const input = z.object({ releaseId: z.uuid() }).safeParse(await request.json().catch(() => null));
    const url = Deno.env.get('SUPABASE_URL');
    const apiKey = Deno.env.get('APP_SUPABASE_PUBLISHABLE_KEY');
    if (!input.success || !url || !apiKey) return fail(400, 'INVALID_INPUT', 'Solicitud de publicación no válida.', headers);
    try {
      const response = await fetch(url + '/functions/v1/reconcile-publication', {
        method: 'POST', headers: { 'Content-Type': 'application/json', apikey: apiKey, 'x-reconcile-token': reconcileToken },
        body: JSON.stringify(input.data), redirect: 'error', signal: AbortSignal.timeout(20_000),
      });
      return new Response(await response.text(), { status: response.status, headers });
    } catch {
      return fail(503, 'RECONCILIATION_UNAVAILABLE', 'La publicación sigue pendiente de comprobación.', headers);
    }
  }
  if (!await requireAdmin(request)) return fail(403, 'FORBIDDEN', 'No tienes permiso para consultar la publicación.', headers);
  const user = userClient(request)!;
  try {
    if (request.method === 'POST') {
      const input = bodySchema.safeParse(await request.json().catch(() => null));
      if (!input.success) return fail(400, 'INVALID_INPUT', 'Solicitud de publicación no válida.', headers);
      const { data: before, error: statusError } = await user.rpc('admin_publication_status', { p_review: false });
      if (statusError) throw new Error('PUBLICATION_STATUS_FAILED');
      const releaseId = before?.pending?.id;
      if (releaseId && input.data.resume) {
        const { error } = await adminClient().rpc('admin_schedule_pages_reconcile', { p_release_id: releaseId, p_resume: true });
        if (error) return fail(409, 'PUBLICATION_NOT_RESUMABLE', 'La publicación ya no requiere reanudación.', headers);
      }
      if (releaseId) {
        const url = Deno.env.get('SUPABASE_URL');
        const token = Deno.env.get('RECONCILE_TOKEN');
        const apiKey = Deno.env.get('APP_SUPABASE_PUBLISHABLE_KEY');
        if (!url || !token || !apiKey) throw new Error('PUBLICATION_NOT_CONFIGURED');
        const response = await fetch(url + '/functions/v1/reconcile-publication', {
          method: 'POST', headers: { 'Content-Type': 'application/json', apikey: apiKey, 'x-reconcile-token': token },
          body: JSON.stringify({ releaseId }), redirect: 'error', signal: AbortSignal.timeout(20_000),
        });
        if (!response.ok && response.status !== 503) throw new Error('RECONCILIATION_UNAVAILABLE');
      }
    }
    const { data, error } = await user.rpc('admin_publication_status', { p_review: false });
    if (error || !data) throw new Error('PUBLICATION_STATUS_FAILED');
    return Response.json(data, { headers });
  } catch {
    return fail(503, 'PUBLICATION_UNAVAILABLE', 'No pudimos comprobar la publicación. Reintenta en unos minutos.', headers);
  }
});
