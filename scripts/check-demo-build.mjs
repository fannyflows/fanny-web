#!/usr/bin/env node
/**
 * Confirm the static demo build can be served from a subdirectory and
 * includes the public SEO tags and indexable intro text.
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

if (!/<html[^>]*\slang="en"/i.test(html)) {
  fail('dist-demo/index.html is missing lang="en" on <html>.');
}

const required = [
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
  ['intro section', /data-testid="demo-intro"/],
  ['intro heading', /<h1>\s*Fanny Web demo\s*<\/h1>/],
  ['intro body', /Fanny Flow Format sample flows/],
  ['intro pace', /Follow pace/],
];

for (const [label, pattern] of required) {
  if (!pattern.test(html)) {
    fail(`dist-demo/index.html is missing ${label}.`);
  }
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
  `Demo build is self-contained with relative asset paths (${assetRefs.length} references) and SEO tags.`,
);
