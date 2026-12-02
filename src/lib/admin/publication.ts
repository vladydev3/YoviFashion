import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { supabaseUrl } from '../catalog/client';

const issueLabels = {
  description: 'Completa la descripción.', price: 'Completa el precio.', categories: 'Selecciona entre 1 y 10 categorías activas.',
  images: 'Guarda entre 1 y 3 fotos válidas.', variants: 'Completa las variantes del producto.',
};
const resultLabels = { included: 'Incluido', excluded: 'Excluido', blocked: 'Bloquea la publicación', retired: 'Retirado' };
const release = z.object({ id: z.uuid(), revision: z.int().positive() });
const publicationStatus = z.object({
  draftRevision: z.int().positive(),
  active: release.extend({ at: z.iso.datetime({ offset: true }) }).nullable(),
  pending: release.extend({ status: z.enum(['queued', 'building', 'needs_attention']) }).nullable(),
  lastError: z.string().nullable(),
  review: z.array(z.object({ id: z.uuid(), name: z.string(), issues: z.array(z.enum(Object.keys(issueLabels) as (keyof typeof issueLabels)[])),
    result: z.enum(['included', 'excluded', 'blocked', 'retired']) })).nullable(),
});
const date = new Intl.DateTimeFormat('es-CU', { dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23', timeZone: 'America/Havana' });

export function setupPublication(client: SupabaseClient, refreshProducts: () => void) {
  const endpoint = new URL(supabaseUrl, location.href);
  const localHosts = ['localhost', '127.0.0.1', '[::1]'];
  const remote = !localHosts.includes(endpoint.hostname)
    && !(import.meta.env.DEV && endpoint.origin === location.origin && location.port === '4322');
  const production = import.meta.env.PROD && remote && !localHosts.includes(location.hostname);
  if (remote && !localHosts.includes(location.hostname) && !production) return;

  document.querySelector<HTMLElement>('#publicacion')!.hidden = false;
  const status = document.querySelector<HTMLElement>('#estado-publicacion')!;
  const changes = document.querySelector<HTMLElement>('#cambios-publicacion')!;
  const command = document.querySelector<HTMLElement>('#comando-publicacion')!;
  command.querySelector('code')!.textContent = remote ? 'npm run snapshot:remote' : 'npm run snapshot:local';
  command.hidden = true;
  const check = document.querySelector<HTMLButtonElement>('#consultar-publicacion')!;
  const resume = document.querySelector<HTMLButtonElement>('#reanudar-publicacion')!;
  const open = document.querySelector<HTMLButtonElement>('#publicar-cambios')!;
  open.hidden = false;
  const dialog = document.querySelector<HTMLDialogElement>('#revision-publicacion')!;
  const dialogStatus = document.querySelector<HTMLElement>('#estado-revision')!;
  const list = document.querySelector<HTMLUListElement>('#productos-revision')!;
  const close = document.querySelector<HTMLButtonElement>('#cerrar-revision')!;
  const confirm = document.querySelector<HTMLButtonElement>('#confirmar-publicacion')!;
  let activeId: string | null | undefined;
  let reviewRevision: number | undefined;
  let requestId: string;
  let refreshing = false;
  let saving = false;

  async function read(withReview = false) {
    const { data, error } = await client.rpc('admin_publication_status', { p_review: withReview })
      .abortSignal(AbortSignal.timeout(10_000));
    const parsed = publicationStatus.safeParse(data);
    return !error && parsed.success ? parsed.data : null;
  }

  async function refresh(reconcile = false) {
    if (refreshing || saving) return;
    refreshing = check.disabled = true;
    try {
      const result = production
        ? await client.functions.invoke('publication-status', { method: reconcile ? 'POST' : 'GET', ...(reconcile ? { body: {} } : {}) })
        : { data: await read(), error: null };
      const parsed = publicationStatus.safeParse(result.data);
      if (result.error || !parsed.success) {
        status.textContent = 'No pudimos consultar la publicación. Pulsa «Comprobar estado» para reintentar.';
        open.disabled = true;
        return;
      }
      const { active, pending, draftRevision, lastError } = parsed.data;
      const current = active ? 'Versión activa desde ' + date.format(new Date(active.at)) + '.' : 'Todavía no hay una versión activa.';
      const progress = pending?.status === 'building' ? (production ? 'Despliegue en curso o verificando la versión publicada.' : 'Generando fichas o esperando que se confirme la activación.')
        : pending?.status === 'needs_attention' ? 'La publicación necesita atención. Puedes comprobarla o reanudar su seguimiento.'
        : pending ? (production ? 'Preparando el despliegue de la versión congelada.' : 'Versión congelada. Esperando la compilación local.')
        : lastError ? 'La última publicación falló. ' + lastError : '';
      status.textContent = [current, progress].filter(Boolean).join(' ');
      const hasChanges = active?.revision !== draftRevision;
      changes.textContent = pending ? (pending.revision !== draftRevision ? 'Hay cambios posteriores a la versión congelada.' : '')
        : hasChanges ? 'Hay cambios pendientes de publicar.'
        : 'No hay revisiones nuevas. Puedes revisar si hay borradores incompletos excluidos.';
      command.hidden = production || !pending;
      resume.hidden = !production || pending?.status !== 'needs_attention';
      confirm.textContent = production ? 'Publicar versión' : 'Congelar versión';
      open.disabled = !!pending;
      const id = active?.id ?? null;
      if (activeId !== undefined && activeId !== id) refreshProducts();
      activeId = id;
    } finally {
      refreshing = check.disabled = false;
    }
  }

  async function review(changed = false) {
    reviewRevision = undefined;
    confirm.disabled = true;
    dialogStatus.textContent = 'Validando borradores…';
    list.replaceChildren();
    const state = await read(true);
    if (!state?.review) {
      dialogStatus.textContent = 'No pudimos validar los borradores. Cierra la revisión y vuelve a intentarlo.';
      return;
    }
    const { review, pending, active, draftRevision } = state;
    const blocked = review.some((item) => item.result === 'blocked');
    const included = review.filter((item) => item.result === 'included').length;
    const excluded = review.filter((item) => item.result === 'excluded').length;
    const summary = (included === 1 ? '1 producto incluido' : included + ' productos incluidos')
      + ' · ' + (excluded === 1 ? '1 borrador incompleto excluido.' : excluded + ' borradores incompletos excluidos.');
    dialogStatus.textContent = pending ? 'Ya hay una versión congelada.' : blocked
      ? 'Corrige los productos publicados que bloquean esta versión.'
      : (changed ? 'Los borradores cambiaron. Revisa la lista actualizada. ' : '') + summary;
    for (const item of review) {
      const row = document.createElement('li');
      row.className = 'flex flex-wrap justify-between gap-x-3 gap-y-1 py-3';
      const link = document.createElement('a');
      link.className = 'text-link wrap-anywhere';
      link.href = '/admin/productos/editar/?' + new URLSearchParams({ id: item.id });
      link.textContent = item.name;
      const label = document.createElement('span');
      label.className = item.result === 'blocked' ? 'text-sm font-semibold text-danger' : 'text-sm text-muted';
      label.textContent = resultLabels[item.result];
      row.append(link, label);
      if (item.issues.length && item.result !== 'retired') {
        const detail = document.createElement('p');
        detail.className = 'w-full text-sm text-muted';
        detail.textContent = item.issues.map((issue) => issueLabels[issue]).join(' ');
        row.append(detail);
      }
      list.append(row);
    }
    if (!pending && !blocked && active?.revision !== draftRevision) {
      reviewRevision = draftRevision;
      requestId = crypto.randomUUID();
      confirm.disabled = false;
    }
  }

  check.addEventListener('click', () => { void refresh(production); });
  resume.addEventListener('click', async () => {
    resume.disabled = true;
    const { error } = await client.functions.invoke('publication-status', { method: 'POST', body: { resume: true } });
    resume.disabled = false;
    if (error) status.textContent = 'No pudimos reanudar las comprobaciones. Vuelve a intentarlo.';
    void refresh();
  });
  open.addEventListener('click', () => {
    dialog.showModal();
    void review();
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', (event) => { if (saving) event.preventDefault(); });
  confirm.addEventListener('click', async () => {
    if (saving || reviewRevision === undefined) return;
    saving = confirm.disabled = close.disabled = true;
    dialogStatus.textContent = production ? 'Iniciando el despliegue…' : 'Congelando la versión…';
    const result = production
      ? await client.functions.invoke('publish-catalog', { body: { requestId, expectedRevision: reviewRevision } })
      : await client.rpc('admin_freeze_publication', { p_request_id: requestId, p_expected_revision: reviewRevision })
        .abortSignal(AbortSignal.timeout(10_000));
    const { data, error } = result;
    saving = close.disabled = false;
    const failureResponse = error && 'context' in error && error.context instanceof Response ? error.context : null;
    const rpcCode = error && 'code' in error ? error.code : undefined;
    const failurePayload = production && failureResponse ? await failureResponse.clone().json().catch(() => null) : null;
    const failureCode = failurePayload?.error?.code ?? error?.message;
    if (!error && (production ? z.object({ releaseId: z.uuid(), status: z.string() }).safeParse(data).success : z.uuid().safeParse(data).success)) {
      dialog.close();
      status.textContent = production ? 'Versión congelada. Iniciando el despliegue automático.' : 'Versión congelada. Esperando la compilación local.';
      command.hidden = production;
      open.disabled = true;
      if (!production) command.focus();
    } else if (rpcCode === 'PT409' || failureResponse?.status === 409
      || failureCode === 'PUBLICATION_INVALID_PRODUCTS' || failureCode === 'INVALID_PRODUCTS') {
      await review(failureCode === 'PUBLICATION_DRAFT_CHANGED');
      if (failureCode === 'INVALID_PRODUCTS' || failureCode === 'PUBLICATION_INVALID_PRODUCTS') {
        dialogStatus.textContent = 'Corrige los productos publicados que bloquean esta versión.';
      }
    } else {
      dialogStatus.textContent = failureCode === 'PUBLICATION_TOO_LARGE'
        ? 'La versión supera el límite de 10 MiB.'
        : 'No pudimos confirmar la versión. Comprueba el estado antes de volver a intentarlo.';
      confirm.disabled = false;
    }
    void refresh();
  });
  window.addEventListener('focus', () => { void refresh(); });
  window.setInterval(() => { if (!document.hidden) void refresh(); }, 5_000);
  void refresh();
  return refresh;
}
