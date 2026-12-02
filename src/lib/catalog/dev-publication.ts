import { z } from 'zod';
import { snapshotSchema } from '../contracts/snapshot';
import { publishableKey, supabaseUrl } from './client';
import { getCatalogProduct, listCatalog } from './public-catalog';
import { readCatalogQuery } from './query';

const settingsSchema = z.object({ releaseId: z.uuid().nullable(), setupMode: z.boolean(), settings: z.unknown() });

async function load() {
  if (!supabaseUrl || !publishableKey) return null;
  const response = await fetch(new URL('/rest/v1/rpc/catalog_settings', supabaseUrl), {
    method: 'POST', headers: { apikey: publishableKey, Authorization: 'Bearer ' + publishableKey, 'Content-Type': 'application/json' },
    body: '{}', signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error('No se pudo consultar la publicación para desarrollo.');
  const state = settingsSchema.parse(await response.json());
  if (state.setupMode || !state.releaseId) return null;
  const products = [];
  const query = readCatalogQuery(new URLSearchParams());
  do {
    const page = await listCatalog(query, AbortSignal.timeout(10_000));
    if (page.releaseId !== state.releaseId) throw new Error('La publicación cambió durante la carga. Reinicia el servidor.');
    for (const item of page.items) {
      const result = await getCatalogProduct(item.slug, AbortSignal.timeout(10_000));
      if (result.releaseId !== state.releaseId) throw new Error('La publicación cambió durante la carga. Reinicia el servidor.');
      if (result.product) products.push(result.product);
    }
    if (page.page * page.pageSize >= page.total) break;
    query.p_page++;
  } while (true);
  return { releaseId: state.releaseId, settings: snapshotSchema.shape.settings.parse(state.settings), products };
}

let publication: ReturnType<typeof load> | undefined;
export function devPublication() {
  return publication ??= load();
}
