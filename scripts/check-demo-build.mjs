#!/usr/bin/env node
/**
 * Confirm the static demo build can be served from a subdirectory.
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
const refs = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(
  (match) => match[1],
);

if (refs.length === 0) {
  console.error('dist-demo/index.html has no script or stylesheet references.');
  process.exit(1);
}

for (const ref of refs) {
  if (ref.startsWith('/') || ref.startsWith('http')) {
    console.error(
      `dist-demo/index.html uses a non-relative asset path: ${ref}`,
    );
    process.exit(1);
  }
}

const assetsDir = join(outDir, 'assets');
if (!existsSync(assetsDir) || readdirSync(assetsDir).length === 0) {
  console.error('dist-demo/assets is missing or empty.');
  process.exit(1);
}

console.log(
  `Demo build is self-contained with relative asset paths (${refs.length} references).`,
);
