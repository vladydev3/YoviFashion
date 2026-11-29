import { describe, expect, test } from 'vitest';
import { validatePhoto } from '../../src/lib/admin/photos';
import { businessDraftSchema } from '../../src/lib/contracts/business';
import { variantDraftSchema } from '../../src/lib/contracts/variants';

describe('Variantes de borrador', () => {
  test('normaliza Unicode, recorta y colapsa espacios al guardar', () => {
    expect(variantDraftSchema.parse({
      mode: 'size_color', variants: [{ size: '  ＸＬ ', color: '  Azul   claro  ' }],
    }).variants).toEqual([{ size: 'XL', color: 'Azul claro' }]);
  });

  test('rechaza duplicados equivalentes e incoherencias de dimensiones', () => {
    expect(variantDraftSchema.safeParse({
      mode: 'size', variants: [{ size: 'Ｍ', color: null }, { size: 'm ', color: null }],
    }).success).toBe(false);
    expect(variantDraftSchema.safeParse({
      mode: 'color', variants: [{ size: 'M', color: 'Azul' }],
    }).success).toBe(false);
  });

  test('permite un borrador sin combinaciones de talla y exige la técnica en modo sin atributos', () => {
    expect(variantDraftSchema.safeParse({ mode: 'size', variants: [] }).success).toBe(true);
    expect(variantDraftSchema.safeParse({ mode: 'none', variants: [] }).success).toBe(false);
    expect(variantDraftSchema.safeParse({ mode: 'none', variants: [{ size: null, color: null }] }).success).toBe(true);
  });
});

const settings = {
  name: '', description: '', address: '', phone: '', email: '', whatsapp_number: '', map_embed_url: '',
  map_directions_url: '', instagram_url: '', facebook_url: '', tiktok_url: '',
  opening_status: 'closed_temporarily', schedule: Array.from({ length: 7 }, () => null),
};

describe('Borrador del negocio', () => {
  test('guarda contactos vacíos como nulos y normaliza WhatsApp', () => {
    const draft = businessDraftSchema.parse({ ...settings, whatsapp_number: '+53 (555) 555-55' });
    expect(draft.whatsapp_number).toBe('5355555555');
    expect(draft.name).toBeNull();
    expect(draft.email).toBeNull();
  });

  test.each([
    ['map_embed_url', 'https://www.google.com/maps/embed/v1/place?key=ficticia'],
    ['map_embed_url', 'https://www.google.com@example.test/maps/embed?pb=example'],
    ['map_directions_url', 'javascript:alert(1)'],
    ['instagram_url', 'https://instagram.com.example.test/perfil'],
    ['tiktok_url', 'https://www.tiktok.com/@perfil/video/12'],
  ])('rechaza enlaces inválidos en %s', (field, value) => {
    expect(businessDraftSchema.safeParse({ ...settings, [field]: value }).success).toBe(false);
  });

  test('permite enlaces de mapas admitidos y exige un intervalo completo', () => {
    expect(businessDraftSchema.safeParse({
      ...settings, map_embed_url: 'https://www.google.com/maps/embed?pb=!1m2', map_directions_url: 'https://maps.app.goo.gl/demo',
    }).success).toBe(true);
    const schedule = [{ opens: '19:00', closes: '08:00' }, ...settings.schedule.slice(1)];
    expect(businessDraftSchema.safeParse({ ...settings, opening_status: 'weekly_schedule', schedule }).success).toBe(false);
    expect(businessDraftSchema.safeParse({ ...settings, opening_status: 'weekly_schedule' }).success).toBe(false);
  });
});

describe('Archivos de fotografía', () => {
  test('comprueba la firma del archivo aunque su extensión y MIME digan JPEG', async () => {
    await expect(validatePhoto(new File(['GIF89a'], 'falso.jpg', { type: 'image/jpeg' }))).rejects.toThrow('JPEG, PNG o WebP');
    await expect(validatePhoto(new File([Uint8Array.of(0xff, 0xd8, 0xff)], 'foto.jpg'))).resolves.toBeUndefined();
  });
});
