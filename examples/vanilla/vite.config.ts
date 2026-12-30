import { defineConfig, type Plugin } from 'vite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

/** Must match the hand-edited head on https://fannyflows.dev/demo/web/. */
const DEMO_TITLE = 'Fanny Web demo – Field desk for non-Flutter web apps';
const DEMO_DESCRIPTION =
  'Field desk is the Fanny Web live demo: the Flutter example ported to the web. Same amber theme, navigation, and screens as Flutter; dark mode, Follow pace, and the same 22 flow catalogs. For non-Flutter web apps.';
const DEMO_CANONICAL = 'https://fannyflows.dev/demo/web/';
const DEMO_IMAGE = 'https://fannyflows.dev/images/fanny-og.png';

function demoHtmlPlugin(): Plugin {
  return {
    name: 'fanny-demo-html',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        if (ctx.server) return html;
        // Static demo: SEO in <head> + <noscript> only. Field desk fills the
        // viewport like the Flutter demo — no visible page intro above #app.
        return html
          .replace(
            /<title>.*?<\/title>/,
            `<title>${DEMO_TITLE}</title>
    <meta name="description" content="${DEMO_DESCRIPTION}" />
    <link rel="canonical" href="${DEMO_CANONICAL}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${DEMO_TITLE}" />
    <meta property="og:description" content="${DEMO_DESCRIPTION}" />
    <meta property="og:url" content="${DEMO_CANONICAL}" />
    <meta property="og:image" content="${DEMO_IMAGE}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${DEMO_TITLE}" />
    <meta name="twitter:description" content="${DEMO_DESCRIPTION}" />
    <meta name="twitter:image" content="${DEMO_IMAGE}" />`,
          )
          .replace(
            '<main id="app"></main>',
            `<main id="app"></main>
    <noscript>
      <p>${DEMO_DESCRIPTION}</p>
    </noscript>`,
          );
      },
    },
  };
}

export default defineConfig(({ mode }) => ({
  root,
  base: mode === 'demo' ? './' : '/',
  plugins: mode === 'demo' ? [demoHtmlPlugin()] : [],
  build: {
    outDir: mode === 'demo' ? 'dist-demo' : 'dist',
    emptyOutDir: true,
  },
  resolve: {
    alias: {
      '@fannyflows/web/mcp-bridge': resolve(
        root,
        '../../src/mcp-bridge/index.ts',
      ),
      '@fannyflows/web/playwright': resolve(
        root,
        '../../src/playwright/index.ts',
      ),
      '@fannyflows/web': resolve(root, '../../src/index.ts'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
  },
}));
