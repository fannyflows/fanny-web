#!/usr/bin/env node
/**
 * Ensure the vendored schema/1.0.json matches the published schema
 * byte-for-byte. Networked; not used by unit tests.
 *
 * Usage: node scripts/check-schema-sync.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PUBLISHED_URL = 'https://fannyflows.dev/schema/1.0.json';
const FALLBACK_URL =
  'https://raw.githubusercontent.com/fannyflows/fanny/main/spec/schema/1.0.json';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const localPath = join(root, 'schema', '1.0.json');
const local = readFileSync(localPath);

async function fetchBytes(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} → HTTP ${response.status}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

let remote;
try {
  remote = await fetchBytes(PUBLISHED_URL);
} catch (firstError) {
  console.warn(
    `Primary schema URL failed (${firstError instanceof Error ? firstError.message : firstError}); trying GitHub raw…`,
  );
  remote = await fetchBytes(FALLBACK_URL);
}

if (!local.equals(remote)) {
  console.error(
    'schema/1.0.json does not match the published Fanny Flow Format 1.0 schema byte-for-byte.',
  );
  console.error(`Local:     ${localPath} (${local.length} bytes)`);
  console.error(`Published: ${PUBLISHED_URL} (${remote.length} bytes)`);
  process.exit(1);
}

console.log(
  `schema/1.0.json matches published schema (${local.length} bytes).`,
);
