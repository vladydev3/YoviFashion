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
  pending: release.extend({ status: z.enum(['queued', 'building']) }).nullable(),
  lastError: z.string().nullable(),
  review: z.array(z.object({ id: z.uuid(), name: z.string(), issues: z.array(z.enum(Object.keys(issueLabels) as (keyof typeof issueLabels)[])),
    result: z.enum(['included', 'excluded', 'blocked', 'retired']) })).nullable(),
});
const date = new Intl.DateTimeFormat('es-CU', { dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23', timeZone: 'America/Havana' });

export function setupPublication(client: SupabaseClient, refreshProducts: () => void) {
  const endpoint = new URL(supabaseUrl, location.href);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname)
    && !(import.meta.env.DEV && endpoint.origin === location.origin && location.port === '4322')) return;

  document.querySelector<HTMLElement>('#publicacion')!.hidden = false;
  const status = document.querySelector<HTMLElement>('#estado-publicacion')!;
  const changes = document.querySelector<HTMLElement>('#cambios-publicacion')!;
  const command = document.querySelector<HTMLElement>('#comando-publicacion')!;
  const check = document.querySelector<HTMLButtonElement>('#consultar-publicacion')!;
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

  async function refresh() {
    if (refreshing || saving) return;
    refreshing = check.disabled = true;
    try {
      const state = await read();
      if (!state) {
        status.textContent = 'No pudimos consultar la publicación. Pulsa «Comprobar estado» para reintentar.';
        open.disabled = true;
        return;
      }
      const { active, pending, draftRevision, lastError } = state;
      const current = active ? 'Versión activa desde ' + date.format(new Date(active.at)) + '.' : 'Todavía no hay una versión activa.';
      const progress = pending?.status === 'building' ? 'Generando fichas o esperando que se confirme la activación.'
        : pending ? 'Versión congelada. Esperando la compilación local.'
        : lastError ? 'La última publicación falló. ' + lastError : '';
      status.textContent = [current, progress].filter(Boolean).join(' ');
      const hasChanges = active?.revision !== draftRevision;
      changes.textContent = pending ? (pending.revision !== draftRevision ? 'Hay cambios posteriores a la versión congelada.' : '')
        : hasChanges ? 'Hay cambios pendientes de publicar.' : 'No hay revisiones nuevas para publicar.';
      command.hidden = !pending;
      open.disabled = !!pending || !hasChanges;
      const id = active?.id ?? null;
      if (activeId !== undefined && activeId !== id) refreshProducts();
      activeId = id;
    } finally {
      refreshing = check.disabled = false;
    }
  }

  async function review(changed = false) {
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

  check.addEventListener('click', refresh);
  open.addEventListener('click', () => {
    dialog.showModal();
    void review();
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', (event) => { if (saving) event.preventDefault(); });
  confirm.addEventListener('click', async () => {
    if (saving || reviewRevision === undefined) return;
    saving = confirm.disabled = close.disabled = true;
    dialogStatus.textContent = 'Congelando la versión…';
    const { data, error } = await client.rpc('admin_freeze_publication', {
      p_request_id: requestId, p_expected_revision: reviewRevision,
    }).abortSignal(AbortSignal.timeout(10_000));
    saving = close.disabled = false;
    if (!error && z.uuid().safeParse(data).success) {
      dialog.close();
      status.textContent = 'Versión congelada. Esperando la compilación local.';
      command.hidden = false;
      open.disabled = true;
      command.focus();
    } else if (error?.code === 'PT409' || error?.message === 'PUBLICATION_INVALID_PRODUCTS') {
      await review(error.message === 'PUBLICATION_DRAFT_CHANGED');
    } else {
      dialogStatus.textContent = error?.message === 'PUBLICATION_TOO_LARGE'
        ? 'La versión supera el límite de 10 MiB.'
        : 'No pudimos confirmar la versión. Pulsa «Congelar versión» para comprobar el mismo intento.';
      confirm.disabled = false;
    }
    void refresh();
  });
  window.addEventListener('focus', refresh);
  window.setInterval(() => { if (!document.hidden) void refresh(); }, 5_000);
  void refresh();
  return refresh;
}
