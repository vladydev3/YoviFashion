import { describe, expect, it } from 'vitest';
import { catalogHref, catalogParams, invalidRange, readCatalogQuery } from '../../src/lib/catalog/query';

describe('consulta pública del catálogo', () => {
  it('conserva filtros repetidos, acentos, centavos y página al compartir la URL', () => {
    const query = readCatalogQuery(new URLSearchParams('q=  Algodón  suave &categoria=ropa&categoria=pantalones&talla=M&genero=mujer&genero=unisex&min=0.01&max=12.99&orden=precio-desc&pagina=2'));
    const href = catalogHref(catalogParams(query));
    expect(query).toMatchObject({ p_search: 'Algodón suave', p_min: 1, p_max: 1299, p_page: 2 });
    expect(readCatalogQuery(new URL(href, 'https://example.test').searchParams)).toEqual(query);
  });

  it('descarta valores inválidos y evita duplicar filtros', () => {
    const query = readCatalogQuery(new URLSearchParams('categoria=ropa&categoria=ropa&categoria=Ropa&talla=%20M%20&genero=infantil&min=2,50&max=1000000&orden=otro&pagina=-2&extra=1'));
    expect(catalogHref(catalogParams(query))).toBe('/?categoria=ropa&talla=M');
  });

  it('descarta la antigua ordenación por valoración', () => {
    expect(readCatalogQuery(new URLSearchParams('orden=valoracion')).p_order).toBe('precio-asc');
  });

  it('detecta un rango invertido y no lo incorpora a la URL', () => {
    const query = readCatalogQuery(new URLSearchParams('q=ropa&min=20&max=10'));
    expect(invalidRange(query)).toBe(true);
    expect(catalogHref(catalogParams(query))).toBe('/?q=ropa');
  });
});
