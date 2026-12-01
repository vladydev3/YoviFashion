import type { APIRoute, GetStaticPaths } from 'astro';
import { localSnapshot } from '../lib/catalog/local-snapshot.mjs';
import { canonicalUrl, siteOrigin } from '../lib/catalog/metadata';

export const getStaticPaths = (() => {
  const snapshot = localSnapshot()?.snapshot;
  if (!siteOrigin || !snapshot) return [];
  const products = snapshot.products.filter(({ variants }) => variants.some(({ available }) => available));
  return [{
    params: { crawler: 'sitemap' },
    props: { paths: ['/', '/tienda/', ...products.map(({ slug }) => '/producto/' + slug + '/')] },
  }];
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => {
  const entries = (props.paths as string[]).map((path) => '<url><loc>' + canonicalUrl(path) + '</loc></url>');
  return new Response('<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + entries.join('\n') + '\n</urlset>\n',
  { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
