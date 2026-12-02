import { formatPrice } from '../contracts/product';
import { cartMessage, cartState, saveCart, type CartItem } from './cart';
import { validateCart, type ValidatedCart } from './public-catalog';

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const itemsRoot = byId('cart-items');
const status = byId('cart-check-status');
const retry = byId<HTMLButtonElement>('cart-retry');
const accept = byId<HTMLButtonElement>('cart-accept');
const whatsapp = byId<HTMLButtonElement>('cart-whatsapp');
const copy = byId<HTMLButtonElement>('cart-copy');
const manual = byId('cart-manual');
const field = byId<HTMLTextAreaElement>('cart-message');
let checked: ValidatedCart | null = null;
let sequence = 0;
let busy = false;
let longPreview = false;

function changes(result: ValidatedCart, items: CartItem[]) {
  return result.items.some((line, i) => line.available && line.priceCents !== items[i].lastSeenPriceCents);
}
function validatedMessage(result: ValidatedCart) {
  return cartMessage(result.items.map((line) => ({
    ...line, name: line.name!, priceCents: line.priceCents!, subtotalCents: line.subtotalCents!,
  })));
}
function hidePreview() {
  longPreview = false;
  manual.hidden = true;
  whatsapp.textContent = 'Consultar por WhatsApp';
}
function element(tag: string, text: string, className = '') {
  const node = document.createElement(tag); node.textContent = text; node.className = className; return node;
}
function render() {
  const { cart, unavailable, invalid } = cartState();
  byId('cart-storage-notice').textContent = [invalid ? 'No se pudo recuperar el carrito anterior.' : '',
    unavailable ? 'El almacenamiento no está disponible. El carrito se perderá al cerrar o recargar.' : ''].filter(Boolean).join(' ');
  byId('cart-empty').hidden = cart.items.length > 0;
  byId('cart-content').hidden = cart.items.length === 0;
  itemsRoot.replaceChildren();
  cart.items.forEach((item, i) => {
    const live = checked?.items[i];
    const card = element('article', '', 'rounded-xl border border-line p-5');
    card.append(element('h2', live?.name ?? item.displaySnapshot.name, 'wrap-anywhere'));
    const size = live?.available ? live.size : item.displaySnapshot.size;
    const color = live?.available ? live.color : item.displaySnapshot.color;
    const details = [size === null ? '' : 'Talla: ' + size, color === null ? '' : 'Color: ' + color].filter(Boolean).join(' · ');
    if (details) card.append(element('p', details, 'mt-2 text-sm text-muted'));
    if (live && !live.available) card.append(element('p', 'No disponible. Retira esta variante para continuar.', 'mt-2 text-sm text-danger'));
    else if (live?.priceCents !== null && live?.priceCents !== undefined) {
      const price = live.priceCents !== item.lastSeenPriceCents
        ? 'Precio anterior: ' + formatPrice(item.lastSeenPriceCents) + ' · Precio actualizado: ' + formatPrice(live.priceCents)
        : 'Precio unitario: ' + formatPrice(live.priceCents);
      card.append(element('p', price, 'mt-2 text-sm'));
      card.append(element('p', 'Subtotal: ' + formatPrice(live.subtotalCents!), 'mt-1 font-semibold'));
    }
    const controls = element('div', '', 'mt-4 flex flex-wrap items-end gap-3');
    const label = element('label', 'Cantidad', 'block w-28') as HTMLLabelElement;
    const input = document.createElement('input');
    input.type = 'number'; input.min = '1'; input.max = '99'; input.step = '1'; input.inputMode = 'numeric'; input.value = String(item.quantity);
    input.setAttribute('aria-label', 'Cantidad de ' + (live?.name ?? item.displaySnapshot.name));
    input.addEventListener('change', () => {
      const quantity = Number(input.value);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
        input.value = String(item.quantity); status.textContent = 'Introduce una cantidad entera entre 1 y 99.'; return;
      }
      saveCart(cartState().cart.items.map((line) => line.variantId === item.variantId ? { ...line, quantity } : line));
    });
    label.append(input); controls.append(label);
    const remove = element('button', 'Eliminar', 'button-secondary') as HTMLButtonElement;
    remove.type = 'button'; remove.setAttribute('aria-label', 'Eliminar ' + (live?.name ?? item.displaySnapshot.name));
    remove.addEventListener('click', () => saveCart(cartState().cart.items.filter((line) => line.variantId !== item.variantId)));
    controls.append(remove); card.append(controls); itemsRoot.append(card);
  });
  const changed = !!checked && changes(checked, cart.items);
  const valid = !!checked && checked.items.every((line) => line.available) && !changed;
  byId('cart-total').textContent = checked ? formatPrice(checked.totalCents) : '—';
  accept.hidden = !changed;
  accept.disabled = busy;
  whatsapp.disabled = busy || !valid || !checked?.whatsappNumber;
  copy.disabled = busy || !valid;
  byId('cart-contact').textContent = checked ? checked.whatsappNumber
    ? 'WhatsApp: +' + checked.whatsappNumber : 'El contacto por WhatsApp estará disponible próximamente.' : '';
}

async function refresh() {
  const request = ++sequence;
  const items = cartState().cart.items;
  checked = null; retry.hidden = true;
  if (!longPreview || !items.length) hidePreview();
  if (!items.length) { status.textContent = ''; render(); return; }
  status.textContent = 'Comprobando el catálogo…'; render();
  try {
    const result = await validateCart(items.map(({ productId, variantId, quantity }) => ({ productId, variantId, quantity })));
    if (request !== sequence) return;
    checked = result;
    const changed = changes(result, items);
    const unavailable = result.items.some((line) => !line.available);
    if (longPreview && (changed || unavailable || !result.whatsappNumber || field.value !== validatedMessage(result))) hidePreview();
    status.textContent = changed ? 'Los precios han cambiado. Revisa y acepta los precios actualizados.'
      : unavailable ? 'Hay productos que ya no están disponibles.' : 'Disponibilidad comprobada. No se reservan productos.';
  } catch {
    if (request !== sequence) return;
    hidePreview();
    status.textContent = 'No pudimos comprobar el catálogo. Inténtalo de nuevo.'; retry.hidden = false;
  }
  render();
}
window.addEventListener('cart-change', () => { hidePreview(); void refresh(); });
retry.addEventListener('click', () => { void refresh(); });
byId('cart-clear').addEventListener('click', () => {
  if (window.confirm('¿Vaciar el carrito?')) saveCart([]);
});
accept.addEventListener('click', () => {
  if (!checked) return;
  const result = checked;
  saveCart(cartState().cart.items.map((item, i) => {
    const line = result.items[i];
    return line.available && line.priceCents !== null && line.name !== null
      ? { ...item, lastSeenPriceCents: line.priceCents, displaySnapshot: { name: line.name, size: line.size, color: line.color } } : item;
  }));
});

async function prepare(action: 'copy' | 'whatsapp') {
  if (busy) return;
  busy = true; render();
  const request = ++sequence;
  const items = cartState().cart.items;
  try {
    const result = await validateCart(items.map(({ productId, variantId, quantity }) => ({ productId, variantId, quantity })));
    if (request !== sequence) return;
    checked = result;
    if (changes(result, items) || result.items.some((line) => !line.available)) {
      hidePreview();
      status.textContent = changes(result, items) ? 'Los precios han cambiado. Revisa y acepta los precios actualizados.' : 'Hay productos que ya no están disponibles.';
      return;
    }
    const message = validatedMessage(result);
    if (longPreview && (!result.whatsappNumber || field.value !== message)) hidePreview();
    field.value = message;
    if (action === 'copy') {
      try {
        await navigator.clipboard.writeText(message);
        if (request === sequence) status.textContent = 'Listado copiado.';
      } catch {
        if (request !== sequence) return;
        manual.hidden = false;
        byId('cart-manual-help').textContent = 'Selecciona el texto y cópialo manualmente.';
        field.focus(); field.select();
      }
    } else if (!result.whatsappNumber) {
      status.textContent = 'El contacto por WhatsApp estará disponible próximamente.';
    } else {
      const base = 'https://wa.me/' + result.whatsappNumber;
      const url = base + '?text=' + encodeURIComponent(message);
      if (url.length <= 1800) {
        hidePreview();
        location.assign(url);
      } else if (longPreview) {
        location.assign(base);
      } else {
        longPreview = true;
        manual.hidden = false;
        byId('cart-manual-help').textContent = 'El listado es largo. Cópialo completo y pégalo en WhatsApp.';
        status.textContent = 'Copia el listado completo antes de abrir WhatsApp.';
        whatsapp.textContent = 'Abrir WhatsApp';
      }
    }
  } catch {
    if (request !== sequence) return;
    hidePreview();
    checked = null; status.textContent = 'No pudimos comprobar el catálogo. Inténtalo de nuevo.'; retry.hidden = false;
  } finally { busy = false; render(); }
}
whatsapp.addEventListener('click', () => { void prepare('whatsapp'); });
copy.addEventListener('click', () => { void prepare('copy'); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !busy) void refresh(); });
window.addEventListener('focus', () => { if (!busy) void refresh(); });
window.setInterval(() => { if (document.visibilityState === 'visible' && !busy && checked) void refresh(); }, 60_000);
void refresh();
