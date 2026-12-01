import { z } from 'zod';

const text = z.string().nullable();
export const catalogSlug = z.string().max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const identity = z.object({ id: z.uuid(), slug: catalogSlug });
const settings = z.strictObject({
  name: text, description: text, address: text, locality: z.literal('Regla'), city: z.literal('La Habana'),
  country: z.literal('Cuba'), whatsappNumber: z.string().regex(/^[1-9]\d{7,14}$/).nullable(),
  phone: text, email: text, mapEmbedUrl: z.url({ protocol: /^https$/, hostname: /^www\.google\.com$/ }).nullable(),
  mapDirectionsUrl: z.url({ protocol: /^https$/ }).nullable(), instagramUrl: z.url({ protocol: /^https$/ }).nullable(),
  facebookUrl: z.url({ protocol: /^https$/ }).nullable(), tiktokUrl: z.url({ protocol: /^https$/ }).nullable(),
  openingStatus: z.enum(['closed_temporarily', 'weekly_schedule']),
  schedule: z.array(z.object({ opens: z.iso.time({ precision: -1 }), closes: z.iso.time({ precision: -1 }) }).nullable()).length(7),
});
const pathId = '[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}';
export const catalogImage = z.object({
  detailPath: z.string().regex(new RegExp('^' + pathId + '/' + pathId + '/detail\\.webp$')),
  thumbPath: z.string().regex(new RegExp('^' + pathId + '/' + pathId + '/thumb\\.webp$')),
  detailWidth: z.int().min(1).max(1280), detailHeight: z.int().min(1).max(1280),
  thumbWidth: z.int().min(1).max(480), thumbHeight: z.int().min(1).max(480),
});
const variant = z.object({ id: z.uuid(), size: z.string().min(1).refine((value) => Array.from(value).length <= 20).nullable(),
  color: z.string().min(1).refine((value) => Array.from(value).length <= 40).nullable(), available: z.boolean() });

export const snapshotProduct = identity.extend({
  name: z.string().min(2), description: z.string().refine((value) => value.trim().length > 0), gender: z.enum(['hombre', 'mujer', 'unisex']),
  priceCents: z.int().min(1).max(99_999_999), variantMode: z.enum(['none', 'size', 'color', 'size_color']),
  categoryIds: z.array(z.uuid()).min(1).max(10), images: z.array(catalogImage).min(1).max(3),
  variants: z.array(variant).min(1).max(100),
});

export const snapshotSchema = z.strictObject({
  schemaVersion: z.literal(1),
  releaseId: z.uuid(),
  sourceRevision: z.int().positive(),
  createdAt: z.iso.datetime({ offset: true }),
  settings,
  categories: z.array(identity.extend({ parentId: z.uuid().nullable(), name: z.string().min(2), position: z.int().nonnegative() })),
  products: z.array(snapshotProduct),
  tombstones: z.array(identity),
}).refine(({ products, tombstones, categories }) => {
  const routes = [...products, ...tombstones];
  const categoryIds = new Set(categories.map(({ id }) => id));
  return new Set(routes.map(({ slug }) => slug)).size === routes.length
    && new Set(routes.map(({ id }) => id)).size === routes.length
    && products.every((product) => product.categoryIds.every((id) => categoryIds.has(id))
      && product.images.every(({ detailPath, thumbPath }) => detailPath.startsWith(product.id + '/')
        && detailPath.slice(0, -11) === thumbPath.slice(0, -10)));
}, 'El snapshot contiene rutas o referencias inconsistentes.');

export const snapshotEnvelopeSchema = z.strictObject({
  releaseId: z.uuid(),
  snapshotHash: z.string().regex(/^[a-f0-9]{64}$/),
  serialized: z.string(),
});
