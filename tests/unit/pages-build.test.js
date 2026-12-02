import { createHash } from 'node:crypto';
import { afterEach, describe, expect, test, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.doUnmock('node:child_process');
  vi.doUnmock('node:fs/promises');
  vi.resetModules();
});

describe('Compilación de Pages', () => {
  test('solo permite el proceso validado de Pages o la vista local', async () => {
    const { default: config } = await import('../../astro.config.mjs');
    const hook = config.integrations[0].hooks['astro:config:setup'];
    vi.stubEnv('CF_PAGES', '1');
    vi.stubEnv('CF_PAGES_BRANCH', 'main');
    vi.stubEnv('CATALOG_PAGES_BUILD', '');
    expect(() => hook({ command: 'build' })).toThrow();
    vi.stubEnv('CATALOG_PAGES_BUILD', 'validated');
    expect(() => hook({ command: 'build' })).not.toThrow();
    vi.stubEnv('CF_PAGES_BRANCH', 'preview');
    expect(() => hook({ command: 'build' })).toThrow();
    vi.stubEnv('CF_PAGES', '');
    expect(() => hook({ command: 'build' })).toThrow();
    process.argv.push('local-preview');
    try { expect(() => hook({ command: 'build' })).not.toThrow(); }
    finally { process.argv.pop(); }
  });

  test.each(['bootstrap', 'publicación'])('inicia Astro solo después de validar %s', async (mode) => {
    const releaseId = '123e4567-e89b-42d3-a456-426614174000';
    const snapshot = { schemaVersion: 1, releaseId, sourceRevision: 1, createdAt: '2026-12-02T00:00:00Z',
      settings: { name: null, description: null, address: null, locality: 'Regla', city: 'La Habana', country: 'Cuba',
        whatsappNumber: null, phone: null, email: null, mapEmbedUrl: null, mapDirectionsUrl: null, instagramUrl: null,
        facebookUrl: null, tiktokUrl: null, openingStatus: 'closed_temporarily', schedule: Array(7).fill(null) },
      categories: [], products: [], tombstones: [] };
    const serialized = JSON.stringify(snapshot);
    const snapshotHash = createHash('sha256').update(serialized).digest('hex');
    const spawn = vi.fn(() => ({ status: 0 }));
    vi.doMock('node:child_process', () => ({ spawnSync: spawn }));
    vi.doMock('node:fs/promises', () => ({ mkdir: vi.fn(), mkdtemp: vi.fn().mockResolvedValue('temporary'),
      writeFile: vi.fn(), rm: vi.fn(), readFile: vi.fn().mockResolvedValue(JSON.stringify({ releaseId, snapshotHash })) }));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => mode === 'bootstrap'
      ? { setupMode: true, releaseId: null } : { releaseId, snapshotHash, serialized } }));
    for (const [key, value] of Object.entries({ CF_PAGES: '1', CF_PAGES_BRANCH: 'main', CF_PAGES_URL: 'https://test.pages.dev',
      PUBLIC_SUPABASE_URL: 'https://example.com', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'public',
      BOOTSTRAP_MODE: mode === 'bootstrap' ? 'true' : 'false', BUILD_SNAPSHOT_TOKEN: 'secret', PUBLIC_SITE_URL: 'https://test.pages.dev' })) vi.stubEnv(key, value);
    await import('../../scripts/build-pages.mjs');
    expect(spawn).toHaveBeenCalledOnce();
    const env = spawn.mock.calls[0][2].env;
    expect(env.CATALOG_PAGES_BUILD).toBe('validated');
    if (mode === 'bootstrap') expect(env.LOCAL_CATALOG_SNAPSHOT).toBeUndefined();
    else {
      expect(env.LOCAL_CATALOG_SNAPSHOT).toBeTruthy();
      expect(env.BUILD_SNAPSHOT_TOKEN).toBeUndefined();
    }
  });

  test('rechaza bootstrap si ya existe una publicación', async () => {
    const spawn = vi.fn();
    vi.doMock('node:child_process', () => ({ spawnSync: spawn }));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ setupMode: true, releaseId: 'existing' }) }));
    for (const [key, value] of Object.entries({ CF_PAGES: '1', CF_PAGES_BRANCH: 'main', CF_PAGES_URL: 'https://test.pages.dev',
      PUBLIC_SUPABASE_URL: 'https://example.com', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'public', BOOTSTRAP_MODE: 'true' })) vi.stubEnv(key, value);
    await expect(import('../../scripts/build-pages.mjs')).rejects.toThrow('Bootstrap solo está permitido');
    expect(spawn).not.toHaveBeenCalled();
  });

  test('rechaza un snapshot cuyo hash no coincide', async () => {
    const spawn = vi.fn();
    vi.doMock('node:child_process', () => ({ spawnSync: spawn }));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({
      releaseId: '123e4567-e89b-42d3-a456-426614174000', snapshotHash: '0'.repeat(64), serialized: '{}' }) }));
    for (const [key, value] of Object.entries({ CF_PAGES: '1', CF_PAGES_BRANCH: 'main', CF_PAGES_URL: 'https://test.pages.dev',
      PUBLIC_SUPABASE_URL: 'https://example.com', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'public', BOOTSTRAP_MODE: 'false',
      BUILD_SNAPSHOT_TOKEN: 'secret', PUBLIC_SITE_URL: 'https://test.pages.dev' })) vi.stubEnv(key, value);
    await expect(import('../../scripts/build-pages.mjs')).rejects.toThrow('no coincide con su hash');
    expect(spawn).not.toHaveBeenCalled();
  });
});
