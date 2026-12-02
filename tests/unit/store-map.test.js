import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { expect, test, vi } from 'vitest';

const page = readFileSync(new URL('../../src/pages/tienda/index.astro', import.meta.url), 'utf8');
const script = ts.transpile(page.match(/<script>([\s\S]*?)<\/script>/)[1]);

test('carga el mapa solo al solicitarlo y conserva la URL configurada', () => {
  let click = () => { throw new Error('Falta el botón'); };
  const button = { dataset: { mapUrl: 'https://www.google.com/maps/embed?pb=example' },
    addEventListener: vi.fn((_event, handler) => { click = handler; }), remove: vi.fn() };
  const frame = {};
  const container = { append: vi.fn() };
  const document = { querySelector: (selector) => selector === '#show-map' ? button : container,
    createElement: vi.fn(() => frame) };
  runInNewContext(script, { document });
  expect(document.createElement).not.toHaveBeenCalled();
  click({ currentTarget: button });
  expect(frame.src).toBe(button.dataset.mapUrl);
  expect(frame.title).toBeTruthy();
  expect(container.append).toHaveBeenCalledWith(frame);
  expect(button.remove).toHaveBeenCalledOnce();
});

test('no falla cuando no hay mapa configurado', () => {
  expect(() => runInNewContext(script, { document: { querySelector: () => null } })).not.toThrow();
});
