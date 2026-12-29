#!/usr/bin/env node
/**
 * Confirm the static demo build can be served from a subdirectory and
 * includes public SEO tags in <head> (and a <noscript> description), without
 * a visible page intro above Field desk.
 * Usage: node scripts/check-demo-build.mjs
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'examples', 'vanilla', 'dist-demo');
const indexPath = join(outDir, 'index.html');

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

const requiredHead = [
  [
    'title',
    /<title>\s*Fanny Web demo – run UI flows in the browser\s*<\/title>/,
  ],
  ['meta description', /<meta\s+name="description"\s+content="[^"]+"/i],
  [
    'canonical',
    /<link\s+rel="canonical"\s+href="https:\/\/fannyflows\.dev\/demo\/web\/"/i,
  ],
  ['og:title', /<meta\s+property="og:title"\s+content="[^"]+"/i],
  ['og:description', /<meta\s+property="og:description"\s+content="[^"]+"/i],
  [
    'og:url',
    /<meta\s+property="og:url"\s+content="https:\/\/fannyflows\.dev\/demo\/web\/"/i,
  ],
  [
    'og:image',
    /<meta\s+property="og:image"\s+content="https:\/\/fannyflows\.dev\/images\/fanny-og\.png"/i,
  ],
  ['twitter:card', /<meta\s+name="twitter:card"\s+content="[^"]+"/i],
  ['twitter:title', /<meta\s+name="twitter:title"\s+content="[^"]+"/i],
  [
    'twitter:description',
    /<meta\s+name="twitter:description"\s+content="[^"]+"/i,
  ],
  [
    'twitter:image',
    /<meta\s+name="twitter:image"\s+content="https:\/\/fannyflows\.dev\/images\/fanny-og\.png"/i,
  ],
];

for (const [label, pattern] of requiredHead) {
  if (!pattern.test(head)) {
    fail(`dist-demo/index.html <head> is missing ${label}.`);
  }
}

if (!/<noscript\b[^>]*>[\s\S]*?<\/noscript>/i.test(body)) {
  fail('dist-demo/index.html body is missing a <noscript> description.');
}

if (!/<noscript\b[^>]*>[\s\S]*JSON UI flows[\s\S]*?<\/noscript>/i.test(body)) {
  fail(
    'dist-demo/index.html <noscript> must describe the demo for non-JS crawlers.',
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
  `Demo build is self-contained with relative asset paths (${assetRefs.length} references), head SEO tags, and no visible intro.`,
);
