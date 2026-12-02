export function snapshotOrigin(value, remote = false) {
  const url = URL.parse(value ?? '');
  const local = url && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (!url || url.username || url.password || url.pathname !== '/' || url.search || url.hash
    || (remote ? url.protocol !== 'https:' || local : url.protocol !== 'http:' || !local)) {
    throw new Error(remote ? 'Configura una URL HTTPS de Supabase remoto.' : 'Configura una URL HTTP de Supabase local.');
  }
  return url;
}

export function sameSnapshotOrigin(first, second, remote) {
  return remote ? first.origin === second.origin : first.port === second.port;
}
