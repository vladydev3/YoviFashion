import { formatPrice, genderLabels, priceInput } from '../contracts/product';
import { catalogHref, catalogParams, catalogSearch, invalidRange, readCatalogQuery, type CatalogQuery } from './query';
import { catalogConnected, listCatalog, showProductImage, watchCatalog, type ListResult } from './public-catalog';

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const root = byId('catalogo');
const filters = byId('catalog-filters');
const filterSidebar = byId('catalog-filters-sidebar');
const filterDialog = byId<HTMLDialogElement>('catalog-filters-dialog');
const openFilters = byId<HTMLButtonElement>('catalog-filters-open');
const closeFilters = byId<HTMLButtonElement>('catalog-filters-close');
const results = byId('catalog-results');
const options = byId('catalog-options');
const search = byId<HTMLInputElement>('q');
const clearSearch = byId<HTMLButtonElement>('clear-search');
const order = byId<HTMLSelectElement>('catalog-order');
const min = byId<HTMLInputElement>('price-min');
const max = byId<HTMLInputElement>('price-max');
const priceError = byId('catalog-price-error');
const notice = byId('catalog-notice');
const title = byId('catalog-status');
const message = byId('catalog-message');
const loading = byId('catalog-loading');
const retry = byId<HTMLButtonElement>('catalog-retry');
const cards = byId('catalog-cards');
const cardTemplate = byId<HTMLTemplateElement>('catalog-card');
const pages = byId('catalog-pages');
const previous = byId<HTMLButtonElement>('page-prev');
const next = byId<HTMLButtonElement>('page-next');
const chips = byId('catalog-chips');

type FacetKey = 'p_categories' | 'p_sizes' | 'p_genders';
const fields = {
  p_categories: byId('facet-categories'),
  p_sizes: byId('facet-sizes'),
  p_genders: byId('facet-genders'),
};
const categoryNames = new Map<string, string>();
const desktop = window.matchMedia('(min-width: 64rem)');
function placeFilters() {
  if (desktop.matches) {
    if (filterDialog.open) filterDialog.close();
    filterSidebar.append(filters);
  } else {
    filterDialog.append(filters);
  }
}
placeFilters();
desktop.addEventListener('change', placeFilters);
openFilters.addEventListener('click', () => filterDialog.showModal());
closeFilters.addEventListener('click', () => filterDialog.close());

let query = readCatalogQuery(new URLSearchParams(location.search));
let searchTimer = 0;
let cardKey = '';
const watcher = watchCatalog((signal) => listCatalog(query, signal), render);

function setUrl(mode: 'push' | 'replace') {
  const href = catalogHref(catalogParams(query));
  if (location.pathname + location.search !== href) {
    history[mode === 'push' ? 'pushState' : 'replaceState'](null, '', href);
  }
}

function setPriceError(text: string, invalidInputs: HTMLInputElement[] = []) {
  priceError.textContent = text;
  priceError.hidden = !text;
  for (const input of [min, max]) input.setAttribute('aria-invalid', String(invalidInputs.includes(input)));
}

function showRangeError() {
  const invalid = invalidRange(query);
  setPriceError(invalid ? 'El precio mínimo no puede superar el máximo' : '', invalid ? [min, max] : []);
}

function restoreForm() {
  search.value = query.p_search;
  clearSearch.hidden = !search.value;
  order.value = query.p_order;
  min.value = query.p_min === null ? '' : String(query.p_min / 100);
  max.value = query.p_max === null ? '' : String(query.p_max / 100);
  showRangeError();
}

function updateNotice(heading: string, description = '', action: 'store' | 'retry' | 'reload' | '' = '') {
  notice.hidden = !heading;
  if (title.textContent !== heading) title.textContent = heading;
  message.textContent = description;
  message.hidden = !description;
  byId('catalog-store').hidden = action !== 'store';
  byId('catalog-reload').hidden = action !== 'reload';
  retry.hidden = action !== 'retry';
}

function start() {
  if (!catalogConnected) return;
  window.clearTimeout(searchTimer);
  results.setAttribute('aria-busy', 'true');
  cards.hidden = true;
  pages.hidden = true;
  loading.hidden = false;
  updateNotice('Comprobando el catálogo…');
  void watcher.refresh();
}

function apply(changes: Partial<CatalogQuery> = {}) {
  query = { ...query, p_search: catalogSearch(search.value), p_page: 1, ...changes };
  clearSearch.hidden = !search.value;
  setUrl('push');
  start();
}

function toggleFacet(key: FacetKey, value: string, selected: boolean) {
  const values: string[] = query[key];
  const updated = selected ? [...values, value] : values.filter((entry) => entry !== value);
  apply({ [key]: updated });
}

function renderFacet(key: FacetKey, entries: { value: string; name: string; nested?: boolean }[]) {
  const field = fields[key];
  const focused = field.contains(document.activeElement) ? (document.activeElement as HTMLInputElement).value : null;
  const container = field.querySelector('div')!;
  const fragment = document.createDocumentFragment();
  for (const { value, name, nested } of entries) {
    const label = document.createElement('label');
    label.className = key === 'p_categories'
      ? 'flex min-h-11 items-center gap-2 rounded-xl border border-line bg-white px-3 text-sm break-words' + (nested ? ' pl-6' : '')
      : 'flex min-h-11 items-center gap-2 break-words' + (nested ? ' pl-3' : '');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.className = 'size-4 shrink-0 accent-action';
    input.value = value;
    input.checked = (query[key] as string[]).includes(value);
    const text = document.createElement('span');
    text.className = 'min-w-0 wrap-anywhere';
    text.textContent = name;
    label.append(input, text);
    input.addEventListener('change', () => toggleFacet(key, value, input.checked));
    fragment.append(label);
  }
  container.replaceChildren(fragment);
  field.hidden = entries.length === 0;
  if (focused) {
    const input = [...container.querySelectorAll('input')].find((entry) => entry.value === focused);
    (input ?? (key === 'p_categories' ? search : desktop.matches ? byId('catalog-filter-heading') : closeFilters)).focus({ preventScroll: true });
  }
}

function addChip(label: string, remove: () => void) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'min-h-11 rounded-full border border-line bg-surface px-3 text-sm wrap-anywhere hover:border-action';
  button.textContent = label + ' ×';
  button.setAttribute('aria-label', 'Quitar filtro ' + label);
  button.addEventListener('click', () => { remove(); byId('clear-filters').focus(); });
  chips.append(button);
}

function renderFilters({ categories, sizes, genders, price }: ListResult['facets']) {
  for (const { slug, name } of categories) categoryNames.set(slug, name);
  renderFacet('p_categories', categories.map(({ slug, name, parentSlug }) => ({ value: slug, name, nested: !!parentSlug })));
  renderFacet('p_sizes', sizes.map((size) => ({ value: size, name: size })));
  renderFacet('p_genders', genders.map((gender) => ({ value: gender, name: genderLabels[gender] })));
  min.placeholder = price.min === null ? '' : String(price.min / 100);
  max.placeholder = price.max === null ? '' : String(price.max / 100);
  chips.replaceChildren();
  for (const value of query.p_categories) addChip(categoryNames.get(value) ?? value, () => toggleFacet('p_categories', value, false));
  for (const value of query.p_sizes) addChip('Talla ' + value, () => toggleFacet('p_sizes', value, false));
  for (const value of query.p_genders) addChip(genderLabels[value], () => toggleFacet('p_genders', value, false));
  for (const [key, label, input] of [['p_min', 'Desde', min], ['p_max', 'Hasta', max]] as const) {
    const value = query[key];
    if (value !== null && !invalidRange(query)) {
      addChip(label + ' ' + formatPrice(value), () => { input.value = ''; apply({ [key]: null }); showRangeError(); });
    }
  }
  byId('catalog-active').hidden = !chips.childElementCount && !invalidRange(query);
}

function renderItems(data: ListResult) {
  const params = catalogParams(query);
  const key = JSON.stringify([params.toString(), data.items]);
  if (key !== cardKey) {
    const fragment = document.createDocumentFragment();
    const back = params.size ? '?' + new URLSearchParams({ volver: params.toString() }) : '';
    for (const item of data.items) {
      const card = cardTemplate.content.cloneNode(true) as DocumentFragment;
      const link = card.querySelector('a')!;
      link.href = '/producto/' + item.slug + '/' + back;
      link.setAttribute('aria-label', item.name);
      card.querySelector('[data-name]')!.textContent = item.name;
      card.querySelector('[data-price]')!.textContent = formatPrice(item.priceCents);
      const { thumbPath, thumbWidth, thumbHeight } = item.thumbnail;
      showProductImage(card.querySelector('img')!, thumbPath, thumbWidth, thumbHeight, '');
      fragment.append(card);
    }
    cards.replaceChildren(fragment);
    cardKey = key;
  }
  const last = Math.max(1, Math.ceil(data.total / data.pageSize));
  cards.hidden = !data.items.length;
  pages.hidden = last === 1;
  previous.disabled = data.page <= 1;
  next.disabled = data.page >= last;
  byId('page-number').textContent = 'Página ' + data.page + ' de ' + last;
}

function render(data: ListResult | null) {
  const ready = !!data && !data.setupMode && data.releaseId === root.dataset.release;
  results.removeAttribute('aria-busy');
  loading.hidden = true;
  byId('catalog-controls').hidden = !!data && !ready;
  filterSidebar.hidden = !ready;
  if (!ready && filterDialog.open) filterDialog.close();
  results.classList.toggle('lg:col-span-2', !ready);
  options.hidden = !ready;
  if (!ready) {
    fields.p_categories.hidden = true;
    cards.hidden = true;
    pages.hidden = true;
    if (!data) updateNotice('No pudimos consultar el catálogo', 'El servicio no está disponible temporalmente.', 'retry');
    else if (data.setupMode) updateNotice('Estamos preparando el catálogo', 'Los productos aparecerán aquí cuando estén disponibles.', 'store');
    else updateNotice('Esta vista aún no tiene las fichas de la publicación activa', 'Recarga para abrir la última versión del catálogo.', 'reload');
    return;
  }
  const knownCategories = new Set(data.categorySelection);
  query = { ...query, p_page: data.page, p_categories: query.p_categories.filter((slug) => knownCategories.has(slug)) };
  setUrl('replace');
  renderFilters(data.facets);
  renderItems(data);
  const count = data.total + (data.total === 1 ? ' producto' : ' productos');
  if (byId('catalog-count').textContent !== count) byId('catalog-count').textContent = count;
  const filtered = catalogParams({ ...query, p_order: 'precio-asc', p_page: 1 }).size > 0;
  updateNotice(data.total ? '' : filtered ? 'No encontramos productos con estos filtros' : 'No hay productos disponibles en este momento');
}

byId<HTMLFormElement>('catalog-search').addEventListener('submit', (event) => { event.preventDefault(); apply(); });
search.addEventListener('input', () => {
  clearSearch.hidden = !search.value;
  watcher.cancel();
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => apply(), 300);
});
clearSearch.addEventListener('click', () => { search.value = ''; apply(); search.focus(); });
order.addEventListener('change', () => apply({ p_order: order.value as CatalogQuery['p_order'] }));
byId<HTMLFormElement>('catalog-price').addEventListener('submit', (event) => {
  event.preventDefault();
  const low = priceInput.safeParse(min.value);
  const high = priceInput.safeParse(max.value);
  if (!low.success || !high.success) {
    const invalidInputs = [!low.success ? min : null, !high.success ? max : null].filter((input) => input !== null);
    setPriceError(low.error?.issues[0].message ?? high.error?.issues[0].message ?? '', invalidInputs);
    invalidInputs[0]?.focus();
    return;
  }
  apply({ p_min: low.data, p_max: high.data });
  showRangeError();
});
byId('clear-filters').addEventListener('click', () => {
  min.value = '';
  max.value = '';
  setPriceError('');
  apply({ p_categories: [], p_sizes: [], p_genders: [], p_min: null, p_max: null });
  (desktop.matches ? byId('catalog-filter-heading') : openFilters).focus();
});
previous.addEventListener('click', () => apply({ p_page: query.p_page - 1 }));
next.addEventListener('click', () => apply({ p_page: query.p_page + 1 }));
retry.addEventListener('click', start);
byId('catalog-reload').addEventListener('click', () => location.reload());
window.addEventListener('popstate', () => {
  query = readCatalogQuery(new URLSearchParams(location.search));
  restoreForm();
  setUrl('replace');
  start();
});
restoreForm();
setUrl('replace');
if (catalogConnected) start();
else loading.hidden = true;
