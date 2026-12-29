#!/usr/bin/env node
/**
 * Pin the Field desk catalogs to a tagged fannyflows/demo-flows release.
 *
 *   npm run sync:field-desk-flows
 *   npm run sync:field-desk-flows -- --check
 *
 * Reads examples/vanilla/demo_flows.lock, downloads that tag's archive,
 * verifies the archive checksum and each per-file sha256, then writes the
 * listed flow files (or fails --check when they drift).
 */
import { createHash } from 'node:crypto';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const lockPath = join(root, 'examples', 'vanilla', 'demo_flows.lock');
const dest = join(root, 'examples', 'vanilla', 'flows', 'dev_flows');

function fail(message, code = 1) {
  console.error(message);
  process.exit(code);
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function readLock() {
  let lock;
  try {
    lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  } catch (error) {
    fail(`Could not read ${lockPath}: ${error.message}`, 2);
  }
  for (const key of [
    'version',
    'commit',
    'archive_url',
    'archive_sha256',
    'source_dir',
  ]) {
    if (typeof lock[key] !== 'string' || lock[key] === '') {
      fail(`examples/vanilla/demo_flows.lock is missing "${key}".`);
    }
  }
  if (!lock.files || typeof lock.files !== 'object') {
    fail('examples/vanilla/demo_flows.lock is missing "files".');
  }
  return lock;
}

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) {
    fail(`Download failed (${response.status}) for ${url}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

function extract(archive, work) {
  const archiveFile = join(work, 'demo-flows.tar.gz');
  writeFileSync(archiveFile, archive);
  const out = join(work, 'extract');
  mkdirSync(out);
  const result = spawnSync('tar', ['-xzf', archiveFile, '-C', out], {
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    fail(
      result.stderr || 'tar failed while extracting the demo-flows archive.',
    );
  }
  return out;
}

function findSource(extractRoot, sourceDir) {
  const stack = [extractRoot];
  while (stack.length) {
    const dir = stack.pop();
    for (const name of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, name.name);
      if (!name.isDirectory()) continue;
      if (name.name === sourceDir) {
        try {
          readFileSync(join(path, 'index.json'));
          return path;
        } catch {
          // Keep looking for the catalog directory.
        }
      }
      stack.push(path);
    }
  }
  fail(`Could not find ${sourceDir}/index.json inside the archive.`);
}

function pinnedFiles(lock, source) {
  const index = JSON.parse(readFileSync(join(source, 'index.json'), 'utf8'));
  if (!Array.isArray(index.flows) || index.flows.length === 0) {
    fail('index.json has no flows list.');
  }
  const pinned = [];
  for (const entry of index.flows) {
    const file = entry?.file;
    const digest = String(entry?.sha256 ?? '').toLowerCase();
    if (typeof file !== 'string' || file.includes('/') || file.includes('\\')) {
      fail(`Refusing unexpected flow path in index: ${file}`);
    }
    const locked = String(lock.files[file] ?? '').toLowerCase();
    if (!locked) fail(`Lock is missing a sha256 for ${file}.`);
    if (locked !== digest) {
      fail(`Lock sha256 for ${file} is ${locked}, index.json has ${digest}.`);
    }
    const bytes = readFileSync(join(source, file));
    const actual = sha256(bytes);
    if (actual !== digest) {
      fail(
        `Archive sha256 mismatch for ${file}: index has ${digest}, file has ${actual}.`,
      );
    }
    pinned.push({ file, bytes, sha256: digest });
  }
  const lockedNames = Object.keys(lock.files).sort();
  const indexNames = pinned.map((item) => item.file).sort();
  if (lockedNames.join('\n') !== indexNames.join('\n')) {
    fail('Lock file list does not match index.json.');
  }
  return pinned;
}

function localExtras(pinnedNames) {
  let names = [];
  try {
    names = readdirSync(dest);
  } catch {
    return [];
  }
  return names
    .filter((name) => name.endsWith('.json') && !pinnedNames.has(name))
    .sort();
}

const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
for (const arg of args) {
  if (arg === '--check') continue;
  fail(
    `Unknown argument: ${arg}\nUsage: npm run sync:field-desk-flows -- [--check]`,
  );
}

const lock = readLock();
console.log(`Pin: demo-flows ${lock.version} (${lock.commit})`);
console.log(`Downloading ${lock.archive_url} …`);
const archive = await download(lock.archive_url);
const archiveSha = sha256(archive);
if (archiveSha !== lock.archive_sha256.toLowerCase()) {
  fail(
    `Archive sha256 mismatch for ${lock.version}.\n` +
      `  lock:     ${lock.archive_sha256}\n` +
      `  download: ${archiveSha}`,
  );
}
console.log('Archive sha256 ok.');

const work = mkdtempSync(join(tmpdir(), 'sync-field-desk-flows-'));
try {
  const source = findSource(extract(archive, work), lock.source_dir);
  const pinned = pinnedFiles(lock, source);
  console.log(`Index sha256s ok (${pinned.length} flows).`);
  const extras = localExtras(new Set(pinned.map((item) => item.file)));

  if (checkOnly) {
    let mismatches = 0;
    for (const item of pinned) {
      let local;
      try {
        local = readFileSync(join(dest, item.file));
      } catch {
        console.error(
          `Missing pinned flow: examples/vanilla/flows/dev_flows/${item.file}`,
        );
        mismatches++;
        continue;
      }
      const localSha = sha256(local);
      if (localSha !== item.sha256 || !local.equals(item.bytes)) {
        console.error(
          `Drift in examples/vanilla/flows/dev_flows/${item.file}: local ${localSha}, pinned ${item.sha256}.`,
        );
        mismatches++;
      }
    }
    if (extras.length) {
      console.log('Local-only files (not in the pin; left alone):');
      for (const name of extras) console.log(`  - ${name}`);
    }
    if (mismatches) {
      fail(
        `\nVendored Field desk flows do not match demo-flows ${lock.version}.\n` +
          'Edit flows in https://github.com/fannyflows/demo-flows, cut a release,\n' +
          'bump examples/vanilla/demo_flows.lock, then run:\n' +
          '  npm run sync:field-desk-flows\n' +
          'Do not edit the pinned files under examples/vanilla/flows/dev_flows directly.',
      );
    }
    console.log(`Vendored flows match demo-flows ${lock.version}.`);
  } else {
    mkdirSync(dest, { recursive: true });
    let wrote = 0;
    for (const item of pinned) {
      const path = join(dest, item.file);
      let same = false;
      try {
        same = readFileSync(path).equals(item.bytes);
      } catch {
        same = false;
      }
      if (same) continue;
      writeFileSync(path, item.bytes);
      wrote++;
    }
    if (extras.length) {
      console.log('Local-only files (not in the pin; left alone):');
      for (const name of extras) console.log(`  - ${name}`);
    }
    console.log(
      wrote === 0
        ? `Vendored flows already match demo-flows ${lock.version}.`
        : `Wrote ${wrote} flow file(s).`,
    );
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
