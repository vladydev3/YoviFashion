import type { z } from 'zod';
import { dimensions, variantDraftSchema, type VariantDraft, type VariantMode } from '../contracts/variants';

export function variantEditor(fieldset: HTMLFieldSetElement, markDirty: () => void) {
  const mode = fieldset.querySelector<HTMLSelectElement>('select')!;
  const list = fieldset.querySelector<HTMLOListElement>('ol')!;
  const add = fieldset.querySelector<HTMLButtonElement>('[data-add]')!;
  const message = fieldset.querySelector<HTMLElement>('[data-variant-error]')!;
  const template = fieldset.querySelector<HTMLTemplateElement>('template')!;
  const rows = () => Array.from(list.querySelectorAll('li'));

  function syncRows() {
    const kind = mode.value as VariantMode;
    list.hidden = add.hidden = kind === 'none';
    add.disabled = rows().length >= 100;
    rows().forEach((row, index, all) => {
      row.querySelector<HTMLElement>('[data-row-label]')!.textContent = 'Variante ' + (index + 1);
      row.querySelector<HTMLElement>('[data-size]')!.hidden = !dimensions[kind].size;
      row.querySelector<HTMLElement>('[data-color]')!.hidden = !dimensions[kind].color;
      row.querySelector<HTMLButtonElement>('[data-up]')!.disabled = index === 0;
      row.querySelector<HTMLButtonElement>('[data-down]')!.disabled = index === all.length - 1;
    });
  }

  function append(variant: VariantDraft) {
    const row = template.content.firstElementChild!.cloneNode(true) as HTMLLIElement;
    row.querySelector<HTMLInputElement>('[data-size] input')!.value = variant.size ?? '';
    row.querySelector<HTMLInputElement>('[data-color] input')!.value = variant.color ?? '';
    row.querySelector<HTMLButtonElement>('[data-up]')!.addEventListener('click', () => {
      row.previousElementSibling?.before(row);
      syncRows();
      row.querySelector<HTMLInputElement>('label:not([hidden]) input')?.focus();
      markDirty();
    });
    row.querySelector<HTMLButtonElement>('[data-down]')!.addEventListener('click', () => {
      row.nextElementSibling?.after(row);
      syncRows();
      row.querySelector<HTMLInputElement>('label:not([hidden]) input')?.focus();
      markDirty();
    });
    row.querySelector<HTMLButtonElement>('[data-remove]')!.addEventListener('click', () => {
      row.remove();
      syncRows();
      add.focus();
      markDirty();
    });
    list.append(row);
    return row;
  }

  mode.addEventListener('change', syncRows);
  add.addEventListener('click', () => {
    const row = append({ size: null, color: null });
    syncRows();
    row.querySelector<HTMLInputElement>('label:not([hidden]) input')?.focus();
    markDirty();
  });
  syncRows();

  return {
    set(kind: VariantMode, variants: VariantDraft[]) {
      mode.value = kind;
      list.replaceChildren();
      if (kind !== 'none') variants.forEach(append);
      syncRows();
    },
    read() {
      const kind = mode.value as VariantMode;
      message.textContent = '';
      return variantDraftSchema.safeParse({
        mode: kind,
        variants: kind === 'none' ? [{ size: null, color: null }] : rows().map((row) => ({
          size: dimensions[kind].size ? row.querySelector<HTMLInputElement>('[data-size] input')!.value : null,
          color: dimensions[kind].color ? row.querySelector<HTMLInputElement>('[data-color] input')!.value : null,
        })),
      });
    },
    showError(error: z.ZodError) {
      const issue = error.issues[0];
      message.textContent = issue.message;
      const row = typeof issue.path[1] === 'number' ? rows()[issue.path[1]] : undefined;
      const field = issue.path[2] === 'color' ? 'color' : 'size';
      (row?.querySelector<HTMLInputElement>('label[data-' + field + ']:not([hidden]) input')
        ?? row?.querySelector<HTMLInputElement>('label:not([hidden]) input') ?? mode).focus();
    },
  };
}
