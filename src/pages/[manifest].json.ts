import type { APIRoute, GetStaticPaths } from 'astro';
import { localSnapshot } from '../lib/catalog/local-snapshot.mjs';

export const getStaticPaths = (() => {
  const publication = localSnapshot();
  return publication ? [{ params: { manifest: 'publication' }, props: publication.manifest }] : [];
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => Response.json(props);
