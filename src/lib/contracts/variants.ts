import { z } from 'zod';

export const variantModes = {
  none: 'Sin atributos',
  size: 'Solo talla',
  color: 'Solo color',
  size_color: 'Talla y color',
} as const;

export type VariantMode = keyof typeof variantModes;
export type VariantDraft = { size: string | null; color: string | null };

function normalizeAttribute(value: string | null) {
  return value?.normalize('NFKC').trim().replace(/\s+/gu, ' ') || null;
}

export const dimensions = {
  none: { size: false, color: false },
  size: { size: true, color: false },
  color: { size: false, color: true },
  size_color: { size: true, color: true },
} satisfies Record<VariantMode, { size: boolean; color: boolean }>;

const attribute = z.string().nullable().transform(normalizeAttribute);
export const variantDraftSchema = z.object({
  mode: z.enum(['none', 'size', 'color', 'size_color']),
  variants: z.array(z.object({ size: attribute, color: attribute })).max(100, 'Guarda como máximo 100 combinaciones.'),
}).superRefine(({ mode, variants }, context) => {
  if (mode === 'none' && variants.length !== 1) {
    context.addIssue({ code: 'custom', message: 'Los productos sin atributos requieren una sola variante.' });
    return;
  }
  const seen = new Set<string>();
  for (const [index, variant] of variants.entries()) {
    for (const [field, label, limit] of [['size', 'talla', 20], ['color', 'color', 40]] as const) {
      const value = variant[field];
      if (dimensions[mode][field] && !value) {
        context.addIssue({ code: 'custom', path: ['variants', index, field], message: 'Completa ' + (field === 'size' ? 'la talla' : 'el color') + '.' });
      } else if ((!dimensions[mode][field] && value) || (value && Array.from(value).length > limit)) {
        context.addIssue({ code: 'custom', path: ['variants', index, field], message: 'Revisa el campo de ' + label + ' (máximo ' + limit + ' caracteres).' });
      }
    }
    const key = JSON.stringify([variant.size?.toLowerCase(), variant.color?.toLowerCase()]);
    if (seen.has(key)) {
      context.addIssue({ code: 'custom', path: ['variants', index], message: 'Esta combinación de talla y color ya existe.' });
    }
    seen.add(key);
  }
});
