import { z } from 'zod';
import { catalogImage, catalogSlug, snapshotProduct } from '../contracts/snapshot';
import { publishableKey, supabaseUrl } from './client';
import { productImageUrl } from './image-url';
import { invalidRange, type CatalogQuery } from './query';

const category = z.object({ slug: catalogSlug, name: z.string().min(2) });
const rating = z.object({ average: z.number().min(1).max(5).nullable(), count: z.int().nonnegative() });
const response = z.object({ releaseId: z.uuid().nullable(), serverTime: z.iso.datetime({ offset: true }) });
const item = snapshotProduct.pick({ id: true, slug: true, name: true, priceCents: true }).extend({
  rating,
  thumbnail: catalogImage.pick({ thumbPath: true, thumbWidth: true, thumbHeight: true }),
});
const catalogList = response.extend({
  setupMode: z.boolean(),
  items: z.array(item).max(24),
  total: z.int().nonnegative(),
  page: z.int().positive(),
  pageSize: z.literal(24),
  categorySelection: z.array(catalogSlug),
  facets: z.object({
    categories: z.array(category.extend({ parentSlug: catalogSlug.nullable() })),
    sizes: z.array(z.string()),
    genders: z.array(snapshotProduct.shape.gender),
    price: z.object({ min: snapshotProduct.shape.priceCents.nullable(), max: snapshotProduct.shape.priceCents.nullable() }),
  }),
});
const product = snapshotProduct.omit({ categoryIds: true }).extend({ categories: z.array(category).min(1), rating });
const catalogProduct = response.extend({
  product: product.nullable(),
  code: z.enum(['NOT_AVAILABLE', 'NOT_FOUND']).nullable(),
}).refine((result) => result.product
  ? result.code === null && !!result.releaseId && result.product.variants.some(({ available }) => available)
  : result.code !== null);
const cartLine = z.object({
  productId: z.uuid(), variantId: z.uuid(), quantity: z.int().min(1).max(99), available: z.boolean(),
  name: z.string().nullable(), size: z.string().nullable(), color: z.string().nullable(),
  priceCents: z.int().min(1).max(99_999_999).nullable(), subtotalCents: z.int().nonnegative().nullable(),
}).refine((line) => line.available
  ? line.name !== null && line.priceCents !== null && line.subtotalCents === line.priceCents * line.quantity
  : line.priceCents === null && line.subtotalCents === null);
const validatedCart = response.extend({
  whatsappNumber: z.string().regex(/^[1-9]\d{7,14}$/).nullable(), items: z.array(cartLine).max(30), totalCents: z.int().nonnegative(),
}).refine((result) => result.totalCents === result.items.reduce((sum, line) => sum + (line.subtotalCents ?? 0), 0));
export type ValidatedCart = z.infer<typeof validatedCart>;

export type ListResult = z.infer<typeof catalogList>;
export type CatalogProduct = z.infer<typeof product>;

export const catalogConnected = !!(supabaseUrl && publishableKey);

async function read<T>(rpc: string, args: object, schema: z.ZodType<T>, signal: AbortSignal) {
  const endpoint = new URL('/rest/v1/rpc/' + rpc, supabaseUrl);
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: publishableKey, Authorization: 'Bearer ' + publishableKey },
    body: JSON.stringify(args),
    cache: 'no-store',
    signal,
  });
  if (!response.ok) throw new Error('CATALOG_REQUEST_FAILED');
  return schema.parse(await response.json());
}

export function listCatalog(query: CatalogQuery, signal: AbortSignal) {
  const args = invalidRange(query) ? { ...query, p_min: null, p_max: null } : query;
  return read('catalog_list', args, catalogList, signal);
}

export function getCatalogProduct(slug: string, signal: AbortSignal) {
  return read('catalog_product', { p_slug: slug }, catalogProduct, signal);
}

export async function validateCart(items: { productId: string; variantId: string; quantity: number }[]) {
  if (!catalogConnected) throw new Error('CATALOG_REQUEST_FAILED');
  const result = await read('catalog_validate_cart', { p_items: items }, validatedCart, AbortSignal.timeout(10_000));
  if (result.items.length !== items.length || result.items.some((line, i) =>
    line.productId !== items[i].productId || line.variantId !== items[i].variantId || line.quantity !== items[i].quantity)) {
    throw new Error('CATALOG_REQUEST_FAILED');
  }
  return result;
}

export function watchCatalog<T>(load: (signal: AbortSignal) => Promise<T>, render: (result: T | null) => void) {
  let pending: AbortController | undefined;
  let failed = false;
  function cancel() {
    pending?.abort();
    pending = undefined;
  }
  async function refresh() {
    cancel();
    const request = new AbortController();
    pending = request;
    let result: T | null = null;
    try {
      result = await load(AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]));
    } catch {
      // The view can retry without presenting unverified stock.
    }
    if (pending !== request) return;
    pending = undefined;
    failed = result === null;
    render(result);
  }
  function resume() {
    if (!pending && document.visibilityState === 'visible') void refresh();
  }
  if (catalogConnected) {
    window.addEventListener('focus', resume);
    window.addEventListener('pageshow', (event) => { if (event.persisted) resume(); });
    document.addEventListener('visibilitychange', resume);
    window.setInterval(() => { if (!failed) resume(); }, 60_000);
  }
  return { cancel, refresh };
}

const number = new Intl.NumberFormat('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export function ratingLabel({ average, count }: z.infer<typeof rating>) {
  if (average === null || count === 0) return 'Sin valoraciones';
  return number.format(average) + ' de 5 · ' + count + (count === 1 ? ' valoración' : ' valoraciones');
}

export function showProductImage(img: HTMLImageElement, path: string, width: number, height: number, alt: string) {
  const fallback = img.nextElementSibling as HTMLElement;
  img.onerror = () => { img.hidden = true; fallback.hidden = false; };
  img.hidden = false;
  fallback.hidden = true;
  img.alt = alt;
  img.width = width;
  img.height = height;
  img.src = productImageUrl(path);
}
