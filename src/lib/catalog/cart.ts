import { z } from 'zod';
import { formatPrice } from '../contracts/product';

export const cartKey = 'catalogo.cart.v1';
const itemSchema = z.strictObject({
  productId: z.uuid(), variantId: z.uuid(), quantity: z.int().min(1).max(99),
  lastSeenPriceCents: z.int().min(1).max(99_999_999),
  displaySnapshot: z.strictObject({ name: z.string().min(1), size: z.string().nullable(), color: z.string().nullable() }),
});
const cartSchema = z.strictObject({ schemaVersion: z.literal(1), updatedAt: z.iso.datetime(), items: z.array(itemSchema).max(30) })
  .refine(({ items }) => new Set(items.map(({ variantId }) => variantId)).size === items.length);
export type CartItem = z.infer<typeof itemSchema>;
export type Cart = z.infer<typeof cartSchema>;
const empty = (): Cart => ({ schemaVersion: 1, updatedAt: new Date().toISOString(), items: [] });
export function parseCart(raw: string | null, now = Date.now()): { cart: Cart; invalid: boolean } {
  if (raw === null) return { cart: empty(), invalid: false };
  try {
    const cart = cartSchema.parse(JSON.parse(raw));
    const age = now - Date.parse(cart.updatedAt);
    if (age < 0 || age >= 30 * 24 * 60 * 60 * 1000) throw new Error('expired');
    return { cart, invalid: false };
  } catch { return { cart: empty(), invalid: true }; }
}

let cart = empty();
let unavailable = false;
let invalid = false;
try {
  const result = parseCart(localStorage.getItem(cartKey));
  cart = result.cart;
  invalid = result.invalid;
  if (invalid) localStorage.removeItem(cartKey);
} catch { unavailable = true; }

export function cartState() { return { cart, unavailable, invalid }; }
export function saveCart(items: CartItem[]) {
  cart = { schemaVersion: 1, updatedAt: new Date().toISOString(), items };
  try { localStorage.setItem(cartKey, JSON.stringify(cart)); unavailable = false; }
  catch { unavailable = true; }
  window.dispatchEvent(new Event('cart-change'));
}
if (typeof window !== 'undefined') window.addEventListener('storage', (event) => {
  if (event.key !== cartKey && event.key !== null) return;
  const result = parseCart(event.key === null ? null : event.newValue);
  cart = result.cart;
  invalid = result.invalid;
  window.dispatchEvent(new Event('cart-change'));
});

export function addItem(items: CartItem[], item: CartItem): { items: CartItem[]; message: string } {
  const existing = items.find((line) => line.variantId === item.variantId);
  if (!existing && items.length === 30) return { items, message: 'El carrito admite hasta 30 variantes.' };
  if (existing && existing.quantity + item.quantity > 99) return { items, message: 'La cantidad máxima por variante es 99.' };
  return { items: existing ? items.map((line) => line === existing ? { ...line, quantity: line.quantity + item.quantity } : line)
    : [...items, item], message: 'Producto añadido al carrito.' };
}

export function cartMessage(items: { name: string; size: string | null; color: string | null; quantity: number; priceCents: number; subtotalCents: number }[]) {
  const lines = items.map((item) => [
    'Producto: ' + item.name, item.size === null ? null : 'Talla: ' + item.size,
    item.color === null ? null : 'Color: ' + item.color, 'Cantidad: ' + item.quantity,
    'Precio unitario: ' + formatPrice(item.priceCents), 'Subtotal: ' + formatPrice(item.subtotalCents),
  ].filter((line) => line !== null).join('\n'));
  return ['Pedido de YoviFashion', ...lines].join('\n\n');
}
