#!/usr/bin/env node
/**
 * Keep the published SDK free of the Node MCP server, and keep
 * fanny-web-mcp packable with its own bin.
 *
 * Usage: node scripts/check-pack.mjs
 * Run after `npm run build` so dist/ and mcp/dist exist.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mcpDir = join(root, 'mcp');

const MCP_RUNTIME_DEPS = ['@modelcontextprotocol/sdk', 'ws', 'zod'];

function fail(message) {
  console.error(message);
  process.exit(1);
}

function packJson(cwd) {
  const result = spawnSync('npm', ['pack', '--dry-run', '--json'], {
    cwd,
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    fail(
      `npm pack --dry-run failed in ${cwd}:\n${result.stderr || result.stdout}`,
    );
  }
  const parsed = JSON.parse(result.stdout);
  return Array.isArray(parsed) ? parsed[0] : parsed;
}

const rootPkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const mcpPkg = JSON.parse(readFileSync(join(mcpDir, 'package.json'), 'utf8'));

if (rootPkg.peerDependencies?.playwright == null) {
  fail('Root package.json must declare playwright as a peer dependency.');
}
if (rootPkg.peerDependenciesMeta?.playwright?.optional !== true) {
  fail('playwright peer dependency must be optional.');
}

if (rootPkg.bin) {
  fail(
    'Root package.json must not declare bin (fanny-web-mcp belongs to mcp/).',
  );
}

const rootFiles = rootPkg.files ?? [];
for (const entry of rootFiles) {
  if (entry === 'mcp' || entry.startsWith('mcp/')) {
    fail(`Root package.json files must not include MCP server paths: ${entry}`);
  }
}

const rootDeps = {
  ...(rootPkg.dependencies ?? {}),
  ...(rootPkg.optionalDependencies ?? {}),
  ...(rootPkg.peerDependencies ?? {}),
};
for (const name of MCP_RUNTIME_DEPS) {
  if (name in rootDeps) {
    fail(
      `Root package.json must not depend on MCP server runtime dep ${name}.`,
    );
  }
}

if (mcpPkg.name !== 'fanny-web-mcp') {
  fail(`mcp/package.json name must be fanny-web-mcp, got ${mcpPkg.name}`);
}
if (mcpPkg.bin?.['fanny-web-mcp'] !== './dist/cli.js') {
  fail('mcp/package.json must declare bin fanny-web-mcp -> ./dist/cli.js');
}
if (mcpPkg.private !== true) {
  fail('mcp/package.json must stay private until published separately.');
}
for (const name of MCP_RUNTIME_DEPS) {
  if (!(name in (mcpPkg.dependencies ?? {}))) {
    fail(`mcp/package.json must declare dependency ${name}.`);
  }
}

const rootPack = packJson(root);
const rootPaths = (rootPack.files ?? []).map((file) => file.path);
const mcpServerPaths = rootPaths.filter(
  (path) => path === 'mcp' || path.startsWith('mcp/'),
);
if (mcpServerPaths.length > 0) {
  fail(
    `Root npm pack must not include mcp/ server files:\n${mcpServerPaths.join('\n')}`,
  );
}

for (const needed of [
  'dist/playwright/index.js',
  'dist/playwright/index.cjs',
  'dist/playwright/index.d.ts',
  'dist/playwright-page.global.js',
]) {
  if (!rootPaths.includes(needed)) {
    fail(`Root npm pack must include ${needed}.`);
  }
}

const mcpPack = packJson(mcpDir);
const mcpPaths = (mcpPack.files ?? []).map((file) => file.path);
if (!mcpPaths.includes('dist/cli.js')) {
  fail('mcp npm pack must include dist/cli.js (run npm run build:mcp first).');
}
if (mcpPack.name !== 'fanny-web-mcp') {
  fail(`mcp npm pack name must be fanny-web-mcp, got ${mcpPack.name}`);
}
if (!mcpPkg.bin?.['fanny-web-mcp']) {
  fail('mcp package.json is missing the fanny-web-mcp bin.');
}

console.log(
  `Pack check ok: root tarball has no mcp/ (${rootPaths.length} files); ` +
    `mcp packs fanny-web-mcp bin with dist/cli.js (${mcpPaths.length} files).`,
);
