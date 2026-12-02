import { z } from 'zod';
import { adminClient, constantTimeEqual, fail, pagesUrl, responseHeaders } from '../_shared/pages-publication.ts';

const requestSchema = z.object({ pagesUrl: z.string().url(), branch: z.string().max(100) });

Deno.serve(async (request) => {
  const headers = responseHeaders(request, 'POST');
  const origin = request.headers.get('origin');
  if (origin && !headers.has('Access-Control-Allow-Origin')) return fail(403, 'FORBIDDEN', 'Solicitud no permitida.', headers);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return fail(405, 'METHOD_NOT_ALLOWED', 'Método no permitido.', headers);
  const expected = Deno.env.get('BUILD_SNAPSHOT_TOKEN');
  const supplied = request.headers.get('x-build-snapshot-token') ?? '';
  if (!expected || !constantTimeEqual(supplied, expected)) return fail(403, 'FORBIDDEN', 'Solicitud no permitida.', headers);
  const input = requestSchema.safeParse(await request.json().catch(() => null));
  if (!input.success || input.data.branch !== 'main' || !pagesUrl(input.data.pagesUrl)) {
    return fail(400, 'INVALID_INPUT', 'Build de publicación no válido.', headers);
  }
  try {
    const { data, error } = await adminClient().rpc('admin_build_pages_snapshot', {
      p_pages_url: input.data.pagesUrl, p_branch: input.data.branch,
    });
    if (error || !data) return fail(409, 'SNAPSHOT_NOT_FOUND', 'No hay un snapshot autorizado para este despliegue.', headers);
    return Response.json(data, { headers });
  } catch {
    return fail(503, 'PUBLICATION_UNAVAILABLE', 'No se pudo obtener el snapshot autorizado.', headers);
  }
});
