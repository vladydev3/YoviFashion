import { z } from 'zod';
import { priceInput } from '../contracts/product';
import { catalogSlug, snapshotProduct } from '../contracts/snapshot';

export const sorts = {
  'precio-asc': 'Precio de menor a mayor',
  'precio-desc': 'Precio de mayor a menor',
  valoracion: 'Mejor valoración',
} as const;
const sort = z.enum(['precio-asc', 'precio-desc', 'valoracion']);
const size = z.string().trim().min(1).refine((value) => Array.from(value).length <= 20);
const gender = snapshotProduct.shape.gender;

export function catalogSearch(value: string) {
  return Array.from(value.trim().replace(/\s+/gu, ' ')).slice(0, 100).join('').trimEnd();
}

export function readCatalogQuery(params: URLSearchParams) {
  function values<T>(key: string, schema: z.ZodType<T>) {
    return [...new Set(params.getAll(key).flatMap((raw) => {
      const parsed = schema.safeParse(raw);
      return parsed.success ? [parsed.data] : [];
    }))];
  }
  function cents(key: string) {
    const raw = params.get(key) ?? '';
    if (raw.includes(',')) return null;
    return priceInput.safeParse(raw).data ?? null;
  }
  const page = params.get('pagina') ?? '';
  return {
    p_search: catalogSearch(params.get('q') ?? ''),
    p_categories: values('categoria', catalogSlug),
    p_sizes: values('talla', size),
    p_genders: values('genero', gender),
    p_min: cents('min'),
    p_max: cents('max'),
    p_order: sort.safeParse(params.get('orden')).data ?? 'precio-asc',
    p_page: /^\d+$/.test(page) && Number(page) >= 1 && Number(page) <= 2_147_483_647 ? Number(page) : 1,
  };
}

export type CatalogQuery = ReturnType<typeof readCatalogQuery>;

export function invalidRange({ p_min, p_max }: CatalogQuery) {
  return p_min !== null && p_max !== null && p_min > p_max;
}

export function catalogParams(query: CatalogQuery) {
  const params = new URLSearchParams();
  if (query.p_search) params.set('q', query.p_search);
  for (const value of query.p_categories) params.append('categoria', value);
  for (const value of query.p_sizes) params.append('talla', value);
  for (const value of query.p_genders) params.append('genero', value);
  if (!invalidRange(query)) {
    if (query.p_min !== null) params.set('min', String(query.p_min / 100));
    if (query.p_max !== null) params.set('max', String(query.p_max / 100));
  }
  if (query.p_order !== 'precio-asc') params.set('orden', query.p_order);
  if (query.p_page > 1) params.set('pagina', String(query.p_page));
  return params;
}

export function catalogHref(params: URLSearchParams) {
  return params.size ? '/?' + params : '/';
}
