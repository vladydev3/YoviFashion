import { createClient } from '@supabase/supabase-js';

export function responseHeaders(request: Request, methods: string) {
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' });
  const origin = request.headers.get('origin');
  const production = Deno.env.get('APP_SITE_URL');
  const local = Deno.env.get('APP_ENV') === 'development' && origin === 'http://localhost:4321';
  if (origin && (origin === production || local)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Headers', 'authorization, apikey, content-type, x-client-info, x-build-snapshot-token, x-reconcile-token');
    headers.set('Access-Control-Allow-Methods', methods + ', OPTIONS');
  }
  return headers;
}

export function fail(status: number, code: string, message: string, headers: Headers) {
  return Response.json({ error: { code, message } }, { status, headers });
}

export function constantTimeEqual(left: string, right: string) {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  let difference = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) difference |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return difference === 0;
}

export function adminClient() {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('APP_SUPABASE_SECRET_KEY');
  if (!url || !key) throw new Error('PUBLICATION_NOT_CONFIGURED');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function userClient(request: Request) {
  const authorization = request.headers.get('authorization');
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('APP_SUPABASE_PUBLISHABLE_KEY');
  if (!token || !url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: 'Bearer ' + token } } });
}

export async function requireAdmin(request: Request) {
  const client = userClient(request);
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!client || !token) return false;
  const [{ data, error }, { data: allowed, error: permissionError }] = await Promise.all([
    client.auth.getUser(token), client.rpc('admin_has_access'),
  ]);
  return !error && !!data.user && !permissionError && allowed === true;
}

export function cloudflareConfig() {
  const account = Deno.env.get('CF_ACCOUNT_ID');
  const project = Deno.env.get('CF_PAGES_PROJECT');
  const token = Deno.env.get('CF_API_TOKEN');
  if (!account || !project || !token) throw new Error('PUBLICATION_NOT_CONFIGURED');
  return { account, project, token };
}

export async function cloudflare(path: string, init: RequestInit = {}) {
  const { account, project, token } = cloudflareConfig();
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/${project}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...init.headers },
    redirect: 'error', signal: AbortSignal.timeout(20_000),
  });
  const body = await response.json().catch(() => null);
  return { response, body };
}

export function deploymentMarker(releaseId: string) {
  return 'catalog-release:' + releaseId;
}

export function deploymentId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9-]{8,64}$/i.test(value);
}

export function pagesUrl(value: unknown) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && /^(?:[a-z0-9-]+\.)+pages\.dev$/i.test(url.hostname) && !url.username && !url.password
      ? url.origin : null;
  } catch { return null; }
}

export async function deploymentCandidates(releaseId: string, requestedAt?: string) {
  const { body } = await cloudflare('/deployments?env=production&per_page=20');
  if (!body?.success || !Array.isArray(body.result)) throw new Error('CLOUDFLARE_LOOKUP_FAILED');
  const earliest = requestedAt ? Date.parse(requestedAt) - 120_000 : 0;
  return body.result.filter((item: any) => item?.deployment_trigger?.metadata?.commit_message === deploymentMarker(releaseId)
    && item?.deployment_trigger?.metadata?.branch === 'main'
    && Date.parse(item?.created_on) >= earliest
    && deploymentId(item?.id) && pagesUrl(item?.url));
}

export async function latestProductionCommit() {
  const { body } = await cloudflare('/deployments?env=production&per_page=20');
  if (!body?.success || !Array.isArray(body.result)) throw new Error('CLOUDFLARE_LOOKUP_FAILED');
  const deployments = body.result.filter((item: any) => item?.deployment_trigger?.metadata?.branch === 'main'
    && item?.latest_stage?.name === 'deploy' && item?.latest_stage?.status === 'success'
    && /^[a-f0-9]{40}$/i.test(item?.deployment_trigger?.metadata?.commit_hash ?? ''));
  deployments.sort((a: any, b: any) => Date.parse(b.created_on) - Date.parse(a.created_on));
  return deployments[0]?.deployment_trigger?.metadata?.commit_hash as string | undefined;
}

