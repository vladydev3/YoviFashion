import { describe, expect, it } from 'vitest';
import { sameSnapshotOrigin, snapshotOrigin } from '../../scripts/snapshot-origin.mjs';

describe('destino de publicación', () => {
  it('separa instancias locales de remotas y exige HTTPS remoto', () => {
    expect(() => snapshotOrigin('https://example.supabase.co')).toThrow();
    expect(() => snapshotOrigin('http://example.supabase.co', true)).toThrow();
    expect(() => snapshotOrigin('https://localhost', true)).toThrow();
    expect(() => snapshotOrigin('https://user@example.supabase.co', true)).toThrow();
    expect(snapshotOrigin('http://127.0.0.1:54321').port).toBe('54321');
  });

  it('requiere la misma instancia remota y admite alias locales', () => {
    const remote = snapshotOrigin('https://one.supabase.co', true);
    expect(sameSnapshotOrigin(remote, snapshotOrigin('https://one.supabase.co/', true), true)).toBe(true);
    expect(sameSnapshotOrigin(remote, snapshotOrigin('https://two.supabase.co', true), true)).toBe(false);
    expect(sameSnapshotOrigin(snapshotOrigin('http://localhost:54321'), snapshotOrigin('http://127.0.0.1:54321'), false)).toBe(true);
  });
});
