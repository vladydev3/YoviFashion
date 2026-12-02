import { describe, expect, test } from 'vitest';
import { formatPrice, productDraftSchema } from '../../src/lib/contracts/product';
import { snapshotProduct } from '../../src/lib/contracts/snapshot';
import { loginSchema, passwordSchema } from '../../supabase/functions/_shared/auth';

const draft = { name: '  Camiseta  ', description: '', gender: 'unisex', categoryIds: [] };

describe('Borrador de producto', () => {
  test('solo necesita un nombre y conserva un precio vacío', () => {
    expect(productDraftSchema.parse({ ...draft, price: '' })).toMatchObject({ name: 'Camiseta', price: null });
  });

  test.each([['12,99', 1299], ['12.9', 1290], ['0,01', 1], ['999999.99', 99_999_999]])(
    'interpreta %s como %s centavos',
    (price, cents) => expect(productDraftSchema.parse({ ...draft, price }).price).toBe(cents),
  );

  test.each(['0', '-1', '1e2', '1.234', '1.000,99', '1000000'])('rechaza el precio %s', (price) => {
    expect(productDraftSchema.safeParse({ ...draft, price }).success).toBe(false);
  });

  test('formatea los centavos sin sumar decimales binarios', () => {
    expect(formatPrice(1299 * 3)).toBe('38,97 USD');
  });
});

describe('Acceso administrativo', () => {
  test('normaliza el alias y conserva la contraseña y el token', () => {
    const password = '  contraseña literal  ';
    expect(loginSchema.parse({ username: ' ADMIN ', password, captchaToken: 'token' })).toEqual({
      username: 'admin', password, captchaToken: 'token',
    });
  });

  test('aplica el mínimo Unicode y el máximo de bytes por separado', () => {
    expect(passwordSchema.safeParse('á'.repeat(15)).success).toBe(false);
    expect(passwordSchema.safeParse('🙂'.repeat(18)).success).toBe(true);
    expect(passwordSchema.safeParse('🙂'.repeat(19)).success).toBe(false);
  });
});

test('el producto publicado admite descripción nula', () => {
  expect(snapshotProduct.shape.description.safeParse(null).success).toBe(true);
  expect(snapshotProduct.shape.description.safeParse('Descripción').success).toBe(true);
});
