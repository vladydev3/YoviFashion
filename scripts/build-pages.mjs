import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { snapshotEnvelopeSchema, snapshotSchema } from '../src/lib/contracts/snapshot.ts';

const fail = (message) => { throw new Error(message); };

if (process.env.CF_PAGES !== '1' || process.env.CF_PAGES_BRANCH !== 'main') fail('La compilación autorizada solo se ejecuta en la rama main de Cloudflare Pages.');
const pagesUrl = process.env.CF_PAGES_URL;
const endpoint = process.env.PUBLIC_SUPABASE_URL;
const publishableKey = process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!pagesUrl || !/^https:\/\/(?:[a-z0-9-]+\.)+pages\.dev\/?$/i.test(pagesUrl) || !endpoint || !publishableKey) {
  fail('Configura la URL de Pages y las variables públicas de Supabase.');
}

if (process.env.BOOTSTRAP_MODE === 'true') {
  const response = await fetch(new URL('/rest/v1/rpc/catalog_settings', endpoint), {
    method: 'POST', headers: { apikey: publishableKey, Authorization: 'Bearer ' + publishableKey, 'Content-Type': 'application/json' },
    body: '{}', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10_000),
  });
  const state = await response.json().catch(() => null);
  if (!response.ok || state?.setupMode !== true || state?.releaseId !== null) {
    fail('Bootstrap solo está permitido cuando la consulta confirma que no hay una publicación activa.');
  }
  const env = { ...process.env, CATALOG_PAGES_BUILD: 'validated' };
  delete env.LOCAL_CATALOG_SNAPSHOT;
  const result = spawnSync(process.execPath, [resolve('node_modules/astro/bin/astro.mjs'), 'build'], { stdio: 'inherit', env });
  if (result.error || result.status !== 0) fail('Astro no pudo generar el bootstrap.');
} else {
const token = process.env.BUILD_SNAPSHOT_TOKEN;
const canonical = process.env.PUBLIC_SITE_URL;
let canonicalUrl;
try { canonicalUrl = canonical ? new URL(canonical) : null; } catch { canonicalUrl = null; }
if (!token || !canonicalUrl || canonicalUrl.protocol !== 'https:' || canonicalUrl.pathname !== '/'
  || canonicalUrl.username || canonicalUrl.password || canonicalUrl.search || canonicalUrl.hash) {
  fail('Configura el origen canónico, Supabase y BUILD_SNAPSHOT_TOKEN en Cloudflare Pages.');
}

const functionUrl = new URL('/functions/v1/build-snapshot', endpoint);
const deadline = Date.now() + 30_000;
let response;
let body;
do {
  response = await fetch(functionUrl, {
    method: 'POST', headers: { apikey: publishableKey, 'Content-Type': 'application/json', 'x-build-snapshot-token': token },
    body: JSON.stringify({ pagesUrl, branch: process.env.CF_PAGES_BRANCH }),
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10_000),
  });
  body = await response.json().catch(() => null);
  if (response.status !== 409 || Date.now() >= deadline) break;
  await new Promise((resolve) => setTimeout(resolve, 2_000));
} while (Date.now() < deadline);
if (!response.ok || !body) fail('No se obtuvo el snapshot autorizado para esta compilación.');

const envelope = snapshotEnvelopeSchema.parse(body);
const serializedBytes = Buffer.byteLength(envelope.serialized, 'utf8');
if (serializedBytes > 10 * 1024 * 1024
  || createHash('sha256').update(envelope.serialized).digest('hex') !== envelope.snapshotHash) {
  fail('El snapshot recibido no coincide con su hash o supera el tamaño permitido.');
}
const snapshot = snapshotSchema.parse(JSON.parse(envelope.serialized));
if (snapshot.releaseId !== envelope.releaseId) fail('El snapshot no corresponde a la publicación pendiente.');

const root = resolve('node_modules', '.cache', 'catalogo-pages-publication');
await mkdir(root, { recursive: true });
const temp = await mkdtemp(join(root, 'build-'));
try {
  const snapshotPath = join(temp, 'snapshot.json');
  await writeFile(snapshotPath, JSON.stringify(envelope), { flag: 'wx' });
  const env = { ...process.env, LOCAL_CATALOG_SNAPSHOT: snapshotPath, CATALOG_PAGES_BUILD: 'validated' };
  delete env.BUILD_SNAPSHOT_TOKEN;
  delete env.APP_SUPABASE_SECRET_KEY;
  delete env.SUPABASE_SERVICE_ROLE_KEY;
  const result = spawnSync(process.execPath, [resolve('node_modules/astro/bin/astro.mjs'), 'build'], { stdio: 'inherit', env });
  if (result.error || result.status !== 0) fail('Astro no pudo generar la publicación.');

  const manifest = JSON.parse(await readFile(resolve('dist/publication.json'), 'utf8'));
  if (manifest.releaseId !== envelope.releaseId || manifest.snapshotHash !== envelope.snapshotHash) fail('El manifiesto generado no coincide con el snapshot autorizado.');
  for (const product of [...snapshot.products, ...snapshot.tombstones]) {
    const html = await readFile(resolve('dist', 'producto', product.slug, 'index.html'), 'utf8');
    if (!html.includes('data-release="' + envelope.releaseId + '"')) fail('No se generó la ficha de ' + product.slug + '.');
  }
} finally {
  await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
}
