import type { APIRoute } from 'astro';
import { localSnapshot } from '../lib/catalog/local-snapshot.mjs';
import { canonicalUrl } from '../lib/catalog/metadata';

export const GET: APIRoute = () => {
  const sitemap = localSnapshot() && canonicalUrl('/sitemap.xml');
  return new Response('User-agent: *\nDisallow: /admin/\n' + (sitemap ? 'Sitemap: ' + sitemap + '\n' : ''),
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
