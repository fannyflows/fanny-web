import { defineConfig, type Plugin } from 'vite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

const DEMO_TITLE = 'Fanny Web demo – run UI flows in the browser';
const DEMO_DESCRIPTION =
  'Run declarative, deterministic JSON UI flows inside a web app. No LLM. Sample flows and the run HUD, behind a development flag.';
const DEMO_CANONICAL = 'https://fannyflows.dev/demo/web/';
const DEMO_IMAGE = 'https://fannyflows.dev/images/fanny-og.png';

const DEMO_INTRO = `
    <section class="demo-intro" data-testid="demo-intro">
      <h1>Fanny Web demo</h1>
      <p>This page runs Fanny Flow Format sample flows in the browser, with the run HUD turned on.</p>
      <p>Tap Run sample flows. The demo starts in Demo pace so each step is easy to follow, with a short caption under the page. Use Follow, Fast, or Demo on the HUD to change the pace. Pause, Step, and Stop work while a flow is running; Stop ends the whole batch. When the batch finishes, the HUD shows a Finished summary. Close hides it. Add ?fanny=0 to the address to view the page with Fanny off.</p>
    </section>`;

function demoHtmlPlugin(): Plugin {
  return {
    name: 'fanny-demo-html',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        if (ctx.server) return html;
        // Only the static demo build gets the public SEO tags and intro.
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
            `${DEMO_INTRO}
    <main id="app"></main>`,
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
      'fanny-web': resolve(root, '../../src/index.ts'),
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
