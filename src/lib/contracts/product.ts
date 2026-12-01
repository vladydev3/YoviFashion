import { z } from 'zod';

export const genderLabels = {
  hombre: 'Hombre',
  mujer: 'Mujer',
  unisex: 'Unisex',
} as const;

export const priceInput = z.string().trim()
  .refine((value) => value === '' || /^\d{1,6}(?:[.,]\d{1,2})?$/.test(value), 'Usa un precio en USD con hasta dos decimales.')
  .transform((value) => {
    if (value === '') return null;
    const [whole, fraction = ''] = value.split(/[.,]/);
    return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  })
  .refine((value) => value === null || (value >= 1 && value <= 99_999_999), 'El precio debe estar entre 0,01 y 999.999,99 USD.');

export const productDraftSchema = z.object({
  name: z.string().trim().refine((value) => {
    const length = Array.from(value).length;
    return length >= 2 && length <= 120;
  }, 'Escribe un nombre de 2 a 120 caracteres.'),
  description: z.string().refine((value) => Array.from(value).length <= 4000, 'Usa un máximo de 4.000 caracteres.'),
  gender: z.enum(['hombre', 'mujer', 'unisex']),
  price: priceInput,
  categoryIds: z.array(z.uuid()).max(10, 'Selecciona hasta 10 categorías.'),
});

export function formatPrice(cents: number) {
  return Math.floor(cents / 100) + ',' + String(cents % 100).padStart(2, '0') + ' USD';
}
