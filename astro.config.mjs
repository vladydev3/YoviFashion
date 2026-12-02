import { defineConfig } from 'astro/config';
import tailwind from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';

const mobile = process.env.MOBILE_DEV === 'true';

export default defineConfig({
  output: 'static',
  trailingSlash: mobile ? 'ignore' : 'always',
  devToolbar: { enabled: false },
  build: { inlineStylesheets: 'never' },
  vite: {
    plugins: [tailwind()],
    build: { assetsInlineLimit: 0 },
    ...(mobile && {
      server: {
        https: { key: readFileSync('.mobile/key.pem'), cert: readFileSync('.mobile/cert.pem') },
        proxy: Object.fromEntries(['/auth/v1', '/rest/v1', '/storage/v1', '/functions/v1', '/realtime/v1'].map((path) => [path, {
          target: 'http://127.0.0.1:54321',
          ws: true,
        }])),
      },
    }),
  },
  integrations: [{
    name: 'require-publication-snapshot',
    hooks: {
      'astro:config:setup': ({ command }) => {
        if (command === 'build' && !(process.env.CF_PAGES === '1' && process.env.CF_PAGES_BRANCH === 'main' && process.env.CATALOG_PAGES_BUILD === 'validated')
          && (process.env.CF_PAGES || !process.argv.includes('local-preview'))) {
          throw new Error('La compilación de producción requiere el flujo de publicación y un snapshot autorizado. Para desarrollo, utiliza npm run build:local.');
        }
      },
    },
  }],
});
