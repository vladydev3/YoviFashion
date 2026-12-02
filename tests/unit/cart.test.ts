import { describe, expect, it } from 'vitest';
import { addItem, cartMessage, parseCart, type CartItem } from '../../src/lib/catalog/cart';

const item: CartItem = { productId: 'f517c110-b282-4c85-b134-14e13e6d028a', variantId: '2d099442-a0e9-4f92-a229-0875caac91b8',
  quantity: 3, lastSeenPriceCents: 1299, displaySnapshot: { name: 'Camiseta', size: 'M', color: null } };

describe('carrito', () => {
  it('conserva el carrito hasta 30 días sin renovar al leer y rechaza datos corruptos', () => {
    const date = '2026-01-01T00:00:00.000Z';
    const raw = JSON.stringify({ schemaVersion: 1, updatedAt: date, items: [item] });
    expect(parseCart(raw, Date.parse(date) + 30 * 86400000 - 1).cart.updatedAt).toBe(date);
    expect(parseCart(raw, Date.parse(date) + 30 * 86400000).invalid).toBe(true);
    expect(parseCart('{').invalid).toBe(true);
  });
  it('suma variantes iguales y respeta los límites sin modificar el carrito original', () => {
    expect(addItem([item], item).items[0].quantity).toBe(6);
    expect(addItem([item], { ...item, quantity: 99 }).items).toEqual([item]);
    const full = Array.from({ length: 30 }, (_, i) => ({ ...item, variantId: String(i) }));
    expect(addItem(full, item).items).toBe(full);
  });
  it('genera el mensaje con la cabecera del pedido y omite atributos ausentes', () => {
    expect(cartMessage([{ name: 'Camiseta', size: 'M', color: null, quantity: 3, priceCents: 1299, subtotalCents: 3897 }]))
      .toBe('Pedido de YoviFashion\n\nProducto: Camiseta\nTalla: M\nCantidad: 3\nPrecio unitario: 12,99 USD\nSubtotal: 38,97 USD');
  });
});
