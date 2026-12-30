#!/usr/bin/env node
/**
 * Confirm the static demo build can be served from a subdirectory and
 * includes the same public SEO tags / noscript copy as
 * https://fannyflows.dev/demo/web/.
 * Usage: node scripts/check-demo-build.mjs
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'examples', 'vanilla', 'dist-demo');
const indexPath = join(outDir, 'index.html');

/** Locked to the published demo page head / noscript (assets may differ). */
const DEMO_TITLE = 'Fanny Web demo – Field desk for non-Flutter web apps';
const DEMO_DESCRIPTION =
  'Field desk is the Fanny Web live demo: the Flutter example ported to the web. Same amber theme, navigation, and screens as Flutter; dark mode, Follow pace, and the same 22 flow catalogs. For non-Flutter web apps.';
const DEMO_CANONICAL = 'https://fannyflows.dev/demo/web/';
const DEMO_IMAGE = 'https://fannyflows.dev/images/fanny-og.png';

if (!existsSync(indexPath)) {
  console.error(`Missing ${indexPath}. Run npm run build:demo first.`);
  process.exit(1);
}

const html = readFileSync(indexPath, 'utf8');

function fail(message) {
  console.error(message);
  process.exit(1);
}

const headMatch = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
if (!headMatch) {
  fail('dist-demo/index.html is missing a <head> element.');
}
const head = headMatch[1];

const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
if (!bodyMatch) {
  fail('dist-demo/index.html is missing a <body> element.');
}
const body = bodyMatch[1];

if (!/<html[^>]*\slang="en"/i.test(html)) {
  fail('dist-demo/index.html is missing lang="en" on <html>.');
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const requiredHead = [
  ['title', new RegExp(`<title>${escapeRegExp(DEMO_TITLE)}</title>`)],
  [
    'meta description',
    new RegExp(
      `<meta\\s+name="description"\\s+content="${escapeRegExp(DEMO_DESCRIPTION)}"`,
    ),
  ],
  [
    'canonical',
    new RegExp(
      `<link\\s+rel="canonical"\\s+href="${escapeRegExp(DEMO_CANONICAL)}"`,
    ),
  ],
  ['og:type', /<meta\s+property="og:type"\s+content="website"/],
  [
    'og:title',
    new RegExp(
      `<meta\\s+property="og:title"\\s+content="${escapeRegExp(DEMO_TITLE)}"`,
    ),
  ],
  [
    'og:description',
    new RegExp(
      `<meta\\s+property="og:description"\\s+content="${escapeRegExp(DEMO_DESCRIPTION)}"`,
    ),
  ],
  [
    'og:url',
    new RegExp(
      `<meta\\s+property="og:url"\\s+content="${escapeRegExp(DEMO_CANONICAL)}"`,
    ),
  ],
  [
    'og:image',
    new RegExp(
      `<meta\\s+property="og:image"\\s+content="${escapeRegExp(DEMO_IMAGE)}"`,
    ),
  ],
  [
    'twitter:card',
    /<meta\s+name="twitter:card"\s+content="summary_large_image"/,
  ],
  [
    'twitter:title',
    new RegExp(
      `<meta\\s+name="twitter:title"\\s+content="${escapeRegExp(DEMO_TITLE)}"`,
    ),
  ],
  [
    'twitter:description',
    new RegExp(
      `<meta\\s+name="twitter:description"\\s+content="${escapeRegExp(DEMO_DESCRIPTION)}"`,
    ),
  ],
  [
    'twitter:image',
    new RegExp(
      `<meta\\s+name="twitter:image"\\s+content="${escapeRegExp(DEMO_IMAGE)}"`,
    ),
  ],
];

for (const [label, pattern] of requiredHead) {
  if (!pattern.test(head)) {
    fail(`dist-demo/index.html <head> is missing or wrong ${label}.`);
  }
}

const noscriptMatch = body.match(/<noscript\b[^>]*>([\s\S]*?)<\/noscript>/i);
if (!noscriptMatch) {
  fail('dist-demo/index.html body is missing a <noscript> description.');
}
const noscriptInner = noscriptMatch[1].trim();
const expectedNoscript = `<p>${DEMO_DESCRIPTION}</p>`;
if (noscriptInner !== expectedNoscript) {
  fail(
    `dist-demo/index.html <noscript> must be exactly:\n${expectedNoscript}\nGot:\n${noscriptInner}`,
  );
}

if (/data-testid=["']demo-intro["']/i.test(html)) {
  fail('dist-demo/index.html must not include a visible demo-intro section.');
}

if (/<h1[^>]*>\s*Fanny Web demo\s*<\/h1>/i.test(body)) {
  fail(
    'dist-demo/index.html must not show a visible “Fanny Web demo” heading above the app.',
  );
}

const appIndex = body.search(/<main\b[^>]*\bid=["']app["']/i);
const noscriptIndex = body.search(/<noscript\b/i);
if (appIndex < 0) {
  fail('dist-demo/index.html body is missing <main id="app">.');
}
if (noscriptIndex >= 0 && noscriptIndex < appIndex) {
  fail(
    'dist-demo/index.html must place <main id="app"> before <noscript> so the app fills the viewport.',
  );
}

const assetRefs = [
  ...html.matchAll(/<(?:script|link)[^>]*(?:src|href)="([^"]+)"/gi),
]
  .map((match) => match[1])
  .filter((ref) => !ref.startsWith('https://fannyflows.dev/'));

if (assetRefs.length === 0) {
  fail('dist-demo/index.html has no script or stylesheet references.');
}

for (const ref of assetRefs) {
  if (ref.startsWith('/') || ref.startsWith('http')) {
    fail(`dist-demo/index.html uses a non-relative asset path: ${ref}`);
  }
}

const assetsDir = join(outDir, 'assets');
if (!existsSync(assetsDir) || readdirSync(assetsDir).length === 0) {
  fail('dist-demo/assets is missing or empty.');
}

console.log(
  `Demo build matches published SEO title/description/canonical/OG/Twitter and noscript; relative assets ok (${assetRefs.length} refs).`,
);
