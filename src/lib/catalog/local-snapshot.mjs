import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { snapshotEnvelopeSchema, snapshotSchema } from '../contracts/snapshot';

function readSnapshot() {
  const path = process.env.LOCAL_CATALOG_SNAPSHOT;
  if (!path) return null;

  const envelope = snapshotEnvelopeSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
  const hash = createHash('sha256').update(envelope.serialized).digest('hex');
  const snapshot = snapshotSchema.parse(JSON.parse(envelope.serialized));
  if (hash !== envelope.snapshotHash || snapshot.releaseId !== envelope.releaseId) {
    throw new Error('El snapshot local no coincide con la versión congelada.');
  }
  return { snapshot, manifest: { releaseId: snapshot.releaseId, snapshotHash: hash } };
}

/** @type {ReturnType<typeof readSnapshot> | undefined} */
let publication;

export function localSnapshot() {
  if (publication === undefined) publication = readSnapshot();
  return publication;
}
