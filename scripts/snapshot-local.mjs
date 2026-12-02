import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { access, mkdir, mkdtemp, readFile, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { createClient } from '@supabase/supabase-js';
import { snapshotEnvelopeSchema, snapshotSchema } from '../src/lib/contracts/snapshot.ts';
import { snapshotOrigin, sameSnapshotOrigin } from './snapshot-origin.mjs';

const output = resolve('output');
const dist = resolve('dist');
const lock = join(output, '.snapshot-local.lock');
const runnerFile = join(output, '.snapshot-local-runner');
const staging = resolve('node_modules', '.cache', 'catalogo-publication');
const astro = resolve('node_modules/astro/bin/astro.mjs');

async function verifyOutput(path, envelope, snapshot) {
  const manifest = JSON.parse(await readFile(join(path, 'publication.json'), 'utf8'));
  if (manifest.releaseId !== envelope.releaseId || manifest.snapshotHash !== envelope.snapshotHash) {
    throw new Error('El manifiesto generado no coincide con la versión congelada.');
  }
  for (const { slug } of [...snapshot.products, ...snapshot.tombstones]) {
    const html = await readFile(join(path, 'producto', slug, 'index.html'), 'utf8');
    if (!html.includes('data-release="' + envelope.releaseId + '"')) throw new Error('Ficha incorrecta: ' + slug);
  }
}

async function moveDirectory(from, to) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      if (process.platform !== 'win32' || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code) || attempt === 5) throw error;
      await setTimeout(200 * (attempt + 1));
    }
  }
}

async function publish(client, cleanupOnly, command) {
  const rpc = async (name, args) => {
    const { data, error } = await client.rpc(name, args);
    if (error) throw new Error(name + ': ' + (error.code || 'CONNECTION_ERROR'));
    return data;
  };
  if (!cleanupOnly) {
    const runner = await readFile(runnerFile, 'utf8').catch(async (error) => {
      if (error.code !== 'ENOENT') throw error;
      const id = randomUUID();
      await writeFile(runnerFile, id, { flag: 'wx' });
      return id;
    });
    const candidate = await rpc('local_begin_publication', { p_runner_id: runner });
    if (candidate) {
      const { pending, ...payload } = candidate;
      const args = { p_release_id: payload.releaseId, p_snapshot_hash: payload.snapshotHash, p_runner_id: runner };
      // Vite watches workspace directories in dev and can hold Windows directory handles open.
      await mkdir(staging, { recursive: true });
      const stage = await mkdtemp(join(staging, 'build-'));
      const built = join(stage, 'site');
      const previous = join(stage, 'previous');
      let movedPrevious = false;
      let keepStage = false;
      try {
        try {
          const envelope = snapshotEnvelopeSchema.parse(payload);
          const snapshot = snapshotSchema.parse(JSON.parse(envelope.serialized));
          if (snapshot.releaseId !== envelope.releaseId
            || createHash('sha256').update(envelope.serialized).digest('hex') !== envelope.snapshotHash) {
            throw new Error('El snapshot recibido no coincide con la versión congelada.');
          }
          const installed = pending && await verifyOutput(dist, envelope, snapshot).then(() => true, () => false);
          if (!installed) {
            const source = join(stage, 'snapshot.json');
            await writeFile(source, JSON.stringify(envelope));
            const env = { ...process.env, LOCAL_CATALOG_SNAPSHOT: source };
            delete env.APP_SUPABASE_SECRET_KEY;
            for (const command of [
              ['check', '--mode', 'local-preview'],
              ['build', '--mode', 'local-preview', '--outDir', built],
            ]) {
              const result = spawnSync(process.execPath, [astro, ...command], { stdio: 'inherit', env });
              if (result.error || result.status !== 0) throw new Error('Astro no pudo completar ' + command[0] + '.');
            }
            await verifyOutput(built, envelope, snapshot);
            movedPrevious = await access(dist).then(() => true, (error) => {
              if (error.code !== 'ENOENT') throw error;
              return false;
            });
            if (movedPrevious) await moveDirectory(dist, previous);
            try {
              await moveDirectory(built, dist);
            } catch (error) {
              if (movedPrevious) {
                keepStage = true;
                await moveDirectory(previous, dist);
                keepStage = false;
              }
              throw error;
            }
          }
        } catch (error) {
          if (pending) await rpc('local_finish_publication', { ...args, p_error: 'Falló la generación o instalación de las fichas.' });
          throw error;
        }
        try {
          if (pending) await rpc('local_finish_publication', args);
        } catch (error) {
          const settings = await rpc('catalog_settings').catch(() => null);
          if (settings?.releaseId !== candidate.releaseId) {
            keepStage = movedPrevious;
            throw new Error('No se pudo confirmar la activación. Ejecuta ' + command + ' para continuar. ' + error.message);
          }
        }
        console.log('Publicación local activa: ' + candidate.releaseId);
      } finally {
        if (keepStage) console.error('La compilación anterior está en ' + previous);
        else await rm(stage, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      }
    } else {
      console.log('No hay una versión congelada. Usa «Publicar cambios» en el panel para preparar una.');
    }
  }

  let processed = 0;
  while (true) {
    const paths = await rpc('local_claim_image_cleanup');
    if (!paths.length) break;
    const { error } = await client.storage.from('product-images').remove(paths);
    if (error || await rpc('local_finish_image_cleanup', { p_paths: paths })) {
      throw new Error('No se confirmó la limpieza de fotos. Reintenta con ' + command + ' -- --cleanup-only.');
    }
    processed += paths.length;
  }
  console.log('Rutas procesadas en la cola de fotos: ' + processed);
}

try {
  const args = process.argv.slice(2);
  const remote = args.includes('--remote');
  const [argument, ...extra] = args.filter((arg) => arg !== '--remote');
  if (args.filter((arg) => arg === '--remote').length > 1) throw new Error('Opción desconocida.');
  if (extra.length || (argument && argument !== '--cleanup-only')) throw new Error('Opción desconocida.');
  if (process.env.CF_PAGES) throw new Error('Este comando solo se ejecuta en local.');
  const url = snapshotOrigin(process.env.SUPABASE_URL, remote);
  const key = process.env.APP_SUPABASE_SECRET_KEY;
  if (!key) throw new Error('Configura APP_SUPABASE_SECRET_KEY en .env.admin.');
  if (argument !== '--cleanup-only') {
    const publicUrl = snapshotOrigin(process.env.PUBLIC_SUPABASE_URL, remote);
    if (!sameSnapshotOrigin(url, publicUrl, remote) || !process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
      throw new Error('Configura .env y .env.admin para usar la misma instancia de Supabase.');
    }
  }
  const client = createClient(url.origin, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, redirect: 'error', signal: AbortSignal.timeout(30_000) }) },
  });
  await mkdir(output, { recursive: true });
  await mkdir(lock).catch((error) => {
    if (error.code === 'EEXIST') throw new Error('Ya hay una ejecución local, o quedó su bloqueo en output/.snapshot-local.lock.');
    throw error;
  });
  try {
    await publish(client, argument === '--cleanup-only', remote ? 'npm run snapshot:remote' : 'npm run snapshot:local');
  } finally {
    await rmdir(lock);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
