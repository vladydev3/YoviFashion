import { createClient } from '@supabase/supabase-js';
import { loginSchema } from '../_shared/auth.ts';

const unavailable = ['TEMPORARILY_UNAVAILABLE', 'El acceso no está disponible temporalmente.'] as const;
const credentials = ['INVALID_CREDENTIALS', 'Usuario o contraseña incorrectos.'] as const;

Deno.serve(async (request) => {
  const origin = request.headers.get('origin');
  const siteUrl = Deno.env.get('APP_SITE_URL');
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' });
  const localOrigin = Deno.env.get('APP_ENV') === 'development' && origin === 'http://localhost:4321';
  if (origin && (localOrigin || (origin.startsWith('https://') && origin === siteUrl))) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Headers', 'content-type, apikey');
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    headers.set('Access-Control-Expose-Headers', 'Retry-After');
  }

  function fail(status: number, [code, message]: readonly [string, string]) {
    return Response.json({ error: { code, message } }, { status, headers });
  }

  if (!headers.has('Access-Control-Allow-Origin')) return fail(403, ['FORBIDDEN', 'Solicitud no permitida.']);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return fail(405, ['METHOD_NOT_ALLOWED', 'Método no permitido.']);

  const input = loginSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return fail(400, ['INVALID_INPUT', 'Revisa los datos de acceso.']);
  const alias = Deno.env.get('ADMIN_USERNAME');
  const email = Deno.env.get('ADMIN_AUTH_EMAIL');
  const url = Deno.env.get('SUPABASE_URL');
  const publicKey = Deno.env.get('APP_SUPABASE_PUBLISHABLE_KEY');
  if (!alias || !email || !url || !publicKey) return fail(503, unavailable);
  if (input.data.username !== alias) return fail(401, credentials);

  let retryAfter: string | null = null;
  const supabase = createClient(url, publicKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input, init) => {
        const response = await fetch(input, init);
        if (response.status === 429) retryAfter = response.headers.get('retry-after');
        return response;
      },
    },
  });

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: input.data.password,
      options: { captchaToken: input.data.captchaToken },
    });

    if (error?.status === 429) {
      headers.set('Retry-After', retryAfter ?? '60');
      return fail(429, ['RATE_LIMITED', 'Hay demasiados intentos. Espera antes de volver a intentarlo.']);
    }
    if (error?.code === 'captcha_failed') {
      return fail(403, ['CAPTCHA_FAILED', 'No se pudo verificar la solicitud. Inténtalo de nuevo.']);
    }
    if (error?.code === 'invalid_credentials' || error?.code === 'email_not_confirmed') return fail(401, credentials);
    if (error || !data.session) return fail(503, unavailable);

    const { data: isAdmin, error: permissionError } = await supabase.rpc('admin_has_access');
    if (permissionError) return fail(503, unavailable);
    if (isAdmin !== true) {
      await supabase.auth.signOut({ scope: 'local' });
      return fail(403, ['FORBIDDEN', 'La sesión no tiene acceso administrativo.']);
    }

    return Response.json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    }, { headers });
  } catch {
    return fail(503, unavailable);
  }
});
