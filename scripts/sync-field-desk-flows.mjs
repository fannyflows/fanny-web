#!/usr/bin/env node
/**
 * Copy the Flutter Field desk catalogs into the web demo unchanged.
 *
 * Source order:
 *   1. FANNY_EXAMPLE_FLOWS
 *   2. ../fanny/example/assets/dev_flows next to this repo
 *   3. GitHub main of fannyflows/fanny
 *
 * Usage: node scripts/sync-field-desk-flows.mjs
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dest = join(root, 'examples', 'vanilla', 'flows', 'dev_flows');
const sibling = join(root, '..', 'fanny', 'example', 'assets', 'dev_flows');
const GITHUB_LIST =
  'https://api.github.com/repos/fannyflows/fanny/contents/example/assets/dev_flows?ref=main';
const GITHUB_RAW =
  'https://raw.githubusercontent.com/fannyflows/fanny/main/example/assets/dev_flows';

mkdirSync(dest, { recursive: true });

async function fromGithub() {
  const response = await fetch(GITHUB_LIST, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!response.ok) {
    throw new Error(`GitHub list failed: HTTP ${response.status}`);
  }
  const entries = await response.json();
  const names = entries
    .filter((entry) => entry.type === 'file' && entry.name.endsWith('.json'))
    .map((entry) => entry.name)
    .sort();
  for (const name of names) {
    const file = await fetch(`${GITHUB_RAW}/${name}`);
    if (!file.ok) throw new Error(`Failed to download ${name}`);
    writeFileSync(join(dest, name), Buffer.from(await file.arrayBuffer()));
  }
  return names;
}

function fromDir(dir) {
  const names = readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort();
  for (const name of names) {
    writeFileSync(join(dest, name), readFileSync(join(dir, name)));
  }
  return names;
}

const source = process.env.FANNY_EXAMPLE_FLOWS;
let names;
if (source) {
  names = fromDir(source);
} else {
  try {
    names = fromDir(sibling);
  } catch {
    names = await fromGithub();
  }
}

if (names.length !== 22) {
  console.error(`Expected 22 Field desk flows, found ${names.length}.`);
  process.exit(1);
}

console.log(`Synced ${names.length} Field desk flows into ${dest}`);
