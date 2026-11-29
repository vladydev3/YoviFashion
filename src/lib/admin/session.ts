import { createClient } from '@supabase/supabase-js';
import { publishableKey, supabaseUrl } from '../catalog/client';

const sessionKey = 'catalogo.admin.session.v1';
const activityKey = 'catalogo.admin.activity.v1';
const inactivityLimit = 30 * 60_000;
const adminRoutes = new Set(['/admin/', '/admin/productos/nuevo/', '/admin/productos/editar/', '/admin/categorias/', '/admin/negocio/']);

export function adminClient() {
  if (!supabaseUrl || !publishableKey) return null;
  return createClient(supabaseUrl, publishableKey, {
    auth: {
      storage: sessionStorage,
      storageKey: sessionKey,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  });
}

export function recordActivity() {
  sessionStorage.setItem(activityKey, String(Date.now()));
}

export function loginDestination(raw: string | null) {
  if (!raw?.startsWith('/') || raw.startsWith('//')) return '/admin/';
  const target = new URL(raw, location.origin);
  return target.origin === location.origin && adminRoutes.has(target.pathname)
    ? target.pathname + target.search
    : '/admin/';
}

export async function requireAdmin(status: HTMLElement) {
  try {
    const client = adminClient();
    if (!client) {
      status.textContent = 'El acceso administrativo está pendiente de configuración.';
      return null;
    }

    const loginUrl = '/admin/login/?returnTo=' + encodeURIComponent(location.pathname + location.search);
    let closing = false;
    const signOut = async (destination: string) => {
      if (closing) return;
      closing = true;
      await client.auth.signOut({ scope: 'local' }).catch(() => undefined);
      sessionStorage.removeItem(sessionKey);
      sessionStorage.removeItem(activityKey);
      location.replace(destination);
    };
    const hasExpired = () => Date.now() - Number(sessionStorage.getItem(activityKey)) >= inactivityLimit;

    const { data: { session } } = await client.auth.getSession();
    if (!session) {
      location.replace(loginUrl);
      return null;
    }
    if (hasExpired()) {
      await signOut(loginUrl);
      return null;
    }

    const { data, error } = await client.rpc('admin_has_access').abortSignal(AbortSignal.timeout(10_000));
    if (error && error.code !== 'PGRST301' && error.code !== '42501') throw error;
    if (data !== true) {
      await signOut(loginUrl);
      return null;
    }

    const logout = document.querySelector<HTMLButtonElement>('#cerrar-sesion')!;
    document.querySelector<HTMLElement>('#admin-nav')!.hidden = false;
    logout.hidden = false;
    logout.addEventListener('click', () => {
      logout.disabled = true;
      void signOut('/admin/login/');
    });
    const checkActivity = () => {
      if (hasExpired()) void signOut(loginUrl);
    };
    const onActivity = () => {
      if (hasExpired()) {
        void signOut(loginUrl);
      } else if (Date.now() - Number(sessionStorage.getItem(activityKey)) >= 1_000) {
        recordActivity();
      }
    };
    window.addEventListener('focus', checkActivity);
    window.addEventListener('pointerdown', onActivity);
    window.addEventListener('keydown', onActivity);
    window.setInterval(checkActivity, 30_000);
    client.auth.onAuthStateChange((event) => {
      // Supabase also broadcasts this event from other tabs with their own sessions.
      if (event === 'SIGNED_OUT' && !closing && !sessionStorage.getItem(sessionKey)) location.replace(loginUrl);
    });
    return client;
  } catch {
    status.textContent = 'No pudimos comprobar el acceso. Recarga la página para reintentar.';
    return null;
  }
}
