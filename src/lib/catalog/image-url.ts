import { supabaseUrl } from './client';

export function productImageUrl(path: string) {
  const base = (supabaseUrl ?? '').replace(/\/$/, '');
  return base + '/storage/v1/object/public/product-images/' + path;
}
