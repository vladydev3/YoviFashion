import { z } from 'zod';

export const businessDays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

const optional = (field: z.ZodType<string>) => z.union([z.literal(''), field]).transform((value) => value || null);
const phonePattern = /^\+?[\d().\s-]+$/u;
const optionalUrl = (pattern: RegExp, message: string) => optional(z.string().max(2048)
  .refine((url) => !/[\s<>"\\]/u.test(url) && pattern.test(url), message));

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Completa la apertura y el cierre en HH:mm.');
export const businessDraftSchema = z.object({
  name: optional(z.string().refine((name) => Array.from(name).length >= 2 && Array.from(name).length <= 80, 'Escribe un nombre de 2 a 80 caracteres.')),
  description: optional(z.string().refine((description) => Array.from(description).length <= 2000, 'Usa un máximo de 2.000 caracteres.')),
  address: optional(z.string().refine((address) => Array.from(address).length <= 250, 'Usa un máximo de 250 caracteres.')),
  phone: optional(z.string().max(40).refine((phone) => phonePattern.test(phone) && /\d/.test(phone), 'Revisa el formato del teléfono.')),
  email: optional(z.email({ error: 'Introduce un correo de contacto válido.' }).max(254)),
  whatsapp_number: optional(z.string()
    .refine((number) => phonePattern.test(number) && /^[1-9]\d{7,14}$/.test(number.replace(/\D/g, '')),
      'Introduce un número de WhatsApp de 8 a 15 dígitos con código de país.')
    .transform((number) => number.replace(/\D/g, ''))),
  map_embed_url: optionalUrl(/^https:\/\/www\.google\.com\/maps\/embed\?pb=[^#&]+(&[^#]*)?$/,
    'Pega la URL de «Insertar un mapa» de Google Maps.'),
  map_directions_url: optionalUrl(/^https:\/\/((www\.)?google\.com\/maps([/?#].*)?|maps\.app\.goo\.gl\/[^?#]+([?#].*)?)$/,
    'Introduce un enlace de ubicación de Google Maps.'),
  instagram_url: optionalUrl(/^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._]+\/?([?#].*)?$/, 'Introduce un enlace de perfil de Instagram.'),
  facebook_url: optionalUrl(/^https:\/\/((www|m)\.)?facebook\.com\/([A-Za-z0-9.-]+\/?([?#].*)?|profile\.php\?id=\d+(&.*)?)$/,
    'Introduce un enlace de perfil de Facebook.'),
  tiktok_url: optionalUrl(/^https:\/\/(www\.)?tiktok\.com\/@[A-Za-z0-9._]+\/?([?#].*)?$/, 'Introduce un enlace de perfil de TikTok.'),
  opening_status: z.enum(['closed_temporarily', 'weekly_schedule']),
  schedule: z.array(z.object({ opens: time, closes: time })
    .refine((day) => day.opens < day.closes, 'La hora de apertura debe ser anterior al cierre.').nullable()).length(7),
}).refine((data) => data.opening_status !== 'weekly_schedule' || data.schedule.some(Boolean),
  { path: ['opening_status'], message: 'Configura al menos un día abierto para activar el horario semanal.' });

export const businessTextFields = [
  { key: 'name', label: 'Nombre comercial', kind: 'text' }, { key: 'description', label: 'Descripción', kind: 'textarea' },
  { key: 'address', label: 'Dirección exacta', kind: 'text' }, { key: 'whatsapp_number', label: 'WhatsApp', kind: 'tel' },
  { key: 'phone', label: 'Teléfono adicional', kind: 'tel' }, { key: 'email', label: 'Correo de contacto', kind: 'email' },
  { key: 'instagram_url', label: 'Instagram', kind: 'url' }, { key: 'facebook_url', label: 'Facebook', kind: 'url' },
  { key: 'tiktok_url', label: 'TikTok', kind: 'url' }, { key: 'map_embed_url', label: 'URL del mapa incrustado', kind: 'url' },
  { key: 'map_directions_url', label: 'Enlace de ubicación', kind: 'url' },
] as const;
