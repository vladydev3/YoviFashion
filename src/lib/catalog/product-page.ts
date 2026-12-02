import { formatPrice, genderLabels } from '../contracts/product';
import { dimensions } from '../contracts/variants';
import { catalogHref, catalogParams, readCatalogQuery } from './query';
import { addItem, cartState, saveCart } from './cart';
import { catalogConnected, getCatalogProduct, ratingLabel, showProductImage, validateCart, watchCatalog, type CatalogProduct } from './public-catalog';

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const root = byId('product-page');
const notice = byId('product-notice');
const status = byId('product-status');
const retry = byId<HTMLButtonElement>('product-retry');
const loading = byId('product-loading');
const detail = byId('product-detail');
const thumbnails = byId('gallery-thumbs');
const openGallery = byId<HTMLButtonElement>('gallery-open');
const previousPhoto = byId<HTMLButtonElement>('gallery-previous');
const nextPhoto = byId<HTMLButtonElement>('gallery-next');
const photoPosition = byId('gallery-position');
const gallery = byId<HTMLDialogElement>('gallery-dialog');
const size = byId<HTMLSelectElement>('product-size');
const color = byId<HTMLSelectElement>('product-color');
const controls = { size, color };

const back = new URLSearchParams(location.search).get('volver') ?? '';
byId<HTMLAnchorElement>('product-back').href = catalogHref(catalogParams(readCatalogQuery(new URLSearchParams(back))));

let current: CatalogProduct | undefined;
let photo = 0;
let selection = { size: '', color: '' };

function showPhoto(product: CatalogProduct) {
  const { detailPath, detailWidth, detailHeight } = product.images[photo];
  const title = product.name + ' · Foto ' + (photo + 1);
  showProductImage(openGallery.querySelector('img')!, detailPath, detailWidth, detailHeight, title);
  openGallery.setAttribute('aria-label', 'Ampliar foto ' + (photo + 1) + ' de ' + product.name);
  photoPosition.textContent = (photo + 1) + ' de ' + product.images.length;
  for (const [index, thumbnail] of [...thumbnails.children].entries()) {
    thumbnail.setAttribute('aria-pressed', String(index === photo));
  }
}

function renderGallery(product: CatalogProduct) {
  photo = Math.min(photo, product.images.length - 1);
  thumbnails.replaceChildren();
  thumbnails.hidden = product.images.length === 1;
  previousPhoto.hidden = nextPhoto.hidden = thumbnails.hidden;
  if (!thumbnails.hidden) {
    const template = byId<HTMLTemplateElement>('gallery-thumbnail');
    for (const [index, image] of product.images.entries()) {
      const button = template.content.firstElementChild!.cloneNode(true) as HTMLButtonElement;
      button.setAttribute('aria-label', 'Ver foto ' + (index + 1) + ' de ' + product.name);
      showProductImage(button.querySelector('img')!, image.thumbPath, image.thumbWidth, image.thumbHeight, '');
      button.addEventListener('click', () => { photo = index; showPhoto(current!); });
      thumbnails.append(button);
    }
  }
  showPhoto(product);
}

function movePhoto(offset: number) {
  if (!current || detail.hidden || current.images.length < 2) return;
  const count = current.images.length;
  photo = (photo + offset + count) % count;
  showPhoto(current);
}

previousPhoto.addEventListener('click', () => movePhoto(-1));
nextPhoto.addEventListener('click', () => movePhoto(1));
let touchStart: Touch | undefined;
let swiped = false;
openGallery.addEventListener('pointerdown', () => { swiped = false; });
openGallery.addEventListener('touchstart', (event) => {
  touchStart = event.touches.length === 1 ? event.touches[0] : undefined;
}, { passive: true });
openGallery.addEventListener('touchcancel', () => { touchStart = undefined; });
openGallery.addEventListener('touchend', (event) => {
  const start = touchStart;
  touchStart = undefined;
  const end = [...event.changedTouches].find(({ identifier }) => identifier === start?.identifier);
  if (!start || !end) return;
  const horizontal = end.clientX - start.clientX;
  const vertical = end.clientY - start.clientY;
  if (Math.abs(horizontal) < 40 || Math.abs(horizontal) <= Math.abs(vertical)) return;
  swiped = true;
  movePhoto(horizontal < 0 ? 1 : -1);
});

function renderVariants(product: CatalogProduct, initialize = false) {
  const mode = dimensions[product.variantMode];
  const stock = product.variants.filter(({ available }) => available);
  const labels = { size: 'talla', color: 'color' };
  for (const key of ['size', 'color'] as const) {
    const available = new Set(stock.map((variant) => variant[key]));
    if (initialize) selection[key] = mode[key] && available.size === 1 ? [...available][0] ?? '' : '';
  }
  for (const key of ['size', 'color'] as const) {
    byId(key + '-field').hidden = !mode[key];
    if (!mode[key]) continue;
    const other = key === 'size' ? 'color' : 'size';
    const values = new Set(product.variants.map((variant) => variant[key]));
    const compatible = new Set(stock.filter((variant) => !selection[other] || variant[other] === selection[other]).map((variant) => variant[key]));
    const entries = [new Option('Elige ' + (key === 'size' ? 'una ' : 'un ') + labels[key], '')];
    for (const value of values) {
      if (value === null) continue;
      const disabled = !compatible.has(value);
      const option = new Option(value + (disabled ? ' · No disponible' : ''), value);
      option.disabled = disabled;
      entries.push(option);
    }
    controls[key].replaceChildren(...entries);
    if (selection[key] && !values.has(selection[key])) selection[key] = '';
    controls[key].value = selection[key];
  }

  const matching = stock.filter((variant) => (!selection.size || variant.size === selection.size)
    && (!selection.color || variant.color === selection.color));
  const missing = (mode.size && !selection.size) || (mode.color && !selection.color);
  const text = !matching.length ? 'La selección ya no está disponible. Cambia la talla o el color.'
    : missing ? 'Selecciona ' + (mode.size && !selection.size && mode.color && !selection.color ? 'talla y color'
      : mode.size && !selection.size ? 'una talla' : 'un color') + '.' : 'Disponible';
  byId('variant-status').textContent = text;
}

function renderProduct(product: CatalogProduct) {
  const previous = current;
  current = product;
  const initialize = !previous || previous.id !== product.id || previous.variantMode !== product.variantMode;
  if (!previous || previous.name !== product.name || JSON.stringify(previous.images) !== JSON.stringify(product.images)) {
    if (gallery.open) gallery.close();
    renderGallery(product);
  }
  if (initialize || JSON.stringify(previous?.variants) !== JSON.stringify(product.variants)) renderVariants(product, initialize);

  byId('product-name').textContent = product.name;
  byId('product-price').textContent = formatPrice(product.priceCents);
  byId('product-description').textContent = product.description;
  byId('product-description').hidden = !product.description?.trim();
  byId('product-gender').textContent = genderLabels[product.gender];
  byId('product-rating').textContent = ratingLabel(product.rating);
  if (!previous || JSON.stringify(previous.categories) !== JSON.stringify(product.categories)) {
    const categories = product.categories.map(({ slug, name }) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.className = 'inline-flex min-h-11 items-center rounded-full border border-line px-3 text-sm hover:border-action';
      link.href = catalogHref(new URLSearchParams({ categoria: slug }));
      link.textContent = name;
      item.append(link);
      return item;
    });
    byId('product-categories').replaceChildren(...categories);
  }
}

for (const key of ['size', 'color'] as const) {
  controls[key].addEventListener('change', () => {
    if (!current) return;
    selection[key] = controls[key].value;
    renderVariants(current);
  });
}
byId<HTMLButtonElement>('product-add').addEventListener('click', async (event) => {
  const button = event.currentTarget as HTMLButtonElement;
  const feedback = byId('product-cart-status');
  const quantity = Number(byId<HTMLInputElement>('product-quantity').value);
  const mode = current && dimensions[current.variantMode];
  if (!current || detail.hidden || !mode) return;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
    feedback.textContent = 'Introduce una cantidad entera entre 1 y 99.'; return;
  }
  if ((mode.size && !selection.size) || (mode.color && !selection.color)) {
    feedback.textContent = 'Selecciona la talla y el color que correspondan.'; return;
  }
  const product = current;
  const variant = product.variants.find((item) => item.available && (!mode.size || item.size === selection.size)
    && (!mode.color || item.color === selection.color));
  if (!variant) { feedback.textContent = 'La selección no está disponible.'; return; }
  button.disabled = true;
  feedback.textContent = 'Comprobando disponibilidad…';
  try {
    const result = await validateCart([{ productId: product.id, variantId: variant.id, quantity }]);
    const line = result.items[0];
    if (!line.available || line.name === null || line.priceCents === null) {
      feedback.textContent = 'La selección ya no está disponible.';
      void watcher.refresh();
      return;
    }
    const added = addItem(cartState().cart.items, { productId: product.id, variantId: variant.id, quantity,
      lastSeenPriceCents: line.priceCents, displaySnapshot: { name: line.name, size: line.size, color: line.color } });
    if (added.items !== cartState().cart.items) saveCart(added.items);
    feedback.textContent = added.message + (cartState().unavailable ? ' El carrito se perderá al cerrar o recargar.' : '');
    byId('product-cart-link').hidden = added.items === cartState().cart.items && added.message !== 'Producto añadido al carrito.';
  } catch { feedback.textContent = 'No pudimos comprobar el catálogo. Inténtalo de nuevo.'; }
  finally { button.disabled = false; }
});
openGallery.addEventListener('click', (event) => {
  if (!current || detail.hidden || (swiped && event.detail > 0)) return;
  const { detailPath, detailWidth, detailHeight } = current.images[photo];
  showProductImage(gallery.querySelector('img')!, detailPath, detailWidth, detailHeight, current.name + ' · Foto ' + (photo + 1));
  gallery.showModal();
});
byId('gallery-close').addEventListener('click', () => gallery.close());
gallery.addEventListener('close', () => { if (!detail.hidden) openGallery.focus(); });

const watcher = watchCatalog((signal) => getCatalogProduct(root.dataset.slug!, signal), (result) => {
  loading.hidden = true;
  retry.disabled = false;
  retry.hidden = !!result;
  const product = result?.product;
  detail.hidden = !product;
  notice.hidden = !!product;
  if (product) {
    renderProduct(product);
  } else {
    if (gallery.open) gallery.close();
    status.textContent = result ? 'Este producto no está disponible' : 'No pudimos comprobar la disponibilidad';
  }
});

retry.addEventListener('click', () => {
  retry.disabled = true;
  status.textContent = 'Comprobando disponibilidad…';
  loading.hidden = false;
  void watcher.refresh();
});
if (catalogConnected) void watcher.refresh();
else {
  loading.hidden = true;
  if (!loading.dataset.tombstone) status.textContent = 'No pudimos comprobar la disponibilidad';
}
