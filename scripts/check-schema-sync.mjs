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
// raw.githubusercontent.com can serve a cached copy for a few minutes after main
// moves. The contents API returns the current bytes of the same file.
const CANONICAL_API_URL =
  'https://api.github.com/repos/fannyflows/fanny/contents/spec/schema/1.0.json?ref=main';
const PUBLISHED_URL = 'https://fannyflows.dev/schema/1.0.json';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const localPath = join(root, 'schema', '1.0.json');
const local = readFileSync(localPath);

async function fetchBytes(url, headers) {
  const response = await fetch(url, headers ? { headers } : undefined);
  if (!response.ok) {
    throw new Error(`${url} → HTTP ${response.status}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

async function fetchCanonical() {
  try {
    return await fetchBytes(CANONICAL_API_URL, {
      Accept: 'application/vnd.github.raw',
      'User-Agent': 'fanny-web-schema-check',
    });
  } catch (error) {
    console.warn(
      `Could not fetch ${CANONICAL_API_URL} (${error instanceof Error ? error.message : error}). Falling back to ${CANONICAL_URL}.`,
    );
    return fetchBytes(CANONICAL_URL);
  }
}

const canonical = await fetchCanonical();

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
