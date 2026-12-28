#!/usr/bin/env node
/**
 * Ensure the vendored schema/1.0.json matches the normative Fanny schema
 * byte-for-byte. Networked; not used by unit tests.
 *
 * Canonical source: GitHub main `spec/schema/1.0.json` (format repo).
 * Also compares https://fannyflows.dev/schema/1.0.json and warns when the
 * site has not redeployed yet.
 *
 * Usage: node scripts/check-schema-sync.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CANONICAL_URL =
  'https://raw.githubusercontent.com/fannyflows/fanny/main/spec/schema/1.0.json';
const PUBLISHED_URL = 'https://fannyflows.dev/schema/1.0.json';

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

const canonical = await fetchBytes(CANONICAL_URL);

if (!local.equals(canonical)) {
  console.error(
    'schema/1.0.json does not match the Fanny format repo schema byte-for-byte.',
  );
  console.error(`Local:      ${localPath} (${local.length} bytes)`);
  console.error(`Canonical:  ${CANONICAL_URL} (${canonical.length} bytes)`);
  process.exit(1);
}

console.log(
  `schema/1.0.json matches canonical format schema (${local.length} bytes).`,
);

try {
  const published = await fetchBytes(PUBLISHED_URL);
  if (!local.equals(published)) {
    console.warn(
      `Note: ${PUBLISHED_URL} differs from the vendored schema (${published.length} vs ${local.length} bytes). The site may not have redeployed yet.`,
    );
  } else {
    console.log(`Also matches published ${PUBLISHED_URL}.`);
  }
} catch (error) {
  console.warn(
    `Could not fetch published schema (${error instanceof Error ? error.message : error}).`,
  );
}
