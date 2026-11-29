import { afterEach, describe, expect, test, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.doUnmock('node:fs');
  vi.resetModules();
});

describe('Configuración de desarrollo móvil', () => {
  test('expone Supabase por HTTPS sin que Astro bloquee sus rutas', async () => {
    vi.stubEnv('MOBILE_DEV', 'true');
    vi.doMock('node:fs', async (original) => {
      const fs = await original();
      return { ...fs, readFileSync: (path, ...args) =>
        typeof path === 'string' && path.startsWith('.mobile/') ? Buffer.from('certificado') : fs.readFileSync(path, ...args) };
    });
    const { default: config } = await import('../../astro.config.mjs');
    expect(config.trailingSlash).toBe('ignore');
    for (const path of ['/auth/v1', '/rest/v1', '/storage/v1', '/functions/v1', '/realtime/v1']) {
      expect(config.vite.server.proxy[path].target).toBe('http://127.0.0.1:54321');
    }
  });

  test('conserva la configuración normal fuera del modo móvil', async () => {
    vi.stubEnv('MOBILE_DEV', '');
    const { default: config } = await import('../../astro.config.mjs');
    expect(config.trailingSlash).toBe('always');
    expect(config.vite.server).toBeUndefined();
  });
});
