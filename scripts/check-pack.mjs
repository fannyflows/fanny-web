#!/usr/bin/env node
/**
 * Keep the published SDK free of the Node MCP server, and keep
 * @fannyflows/mcp packable with its own bin.
 *
 * Usage: node scripts/check-pack.mjs
 * Run after `npm run build` so dist/ and mcp/dist exist.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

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

async function fileHasSourceMappingUrl(absPath) {
  const stream = createReadStream(absPath, { encoding: 'utf8' });
  const rl = createInterface({ input: stream, crlfDelay: Infinity });
  for await (const line of rl) {
    if (line.includes('sourceMappingURL=')) {
      rl.close();
      stream.destroy();
      return true;
    }
  }
  return false;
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
    'Root package.json must not declare bin (@fannyflows/mcp belongs to mcp/).',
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

if (rootPkg.name !== '@fannyflows/web') {
  fail(`Root package.json name must be @fannyflows/web, got ${rootPkg.name}`);
}
if (rootPkg.publishConfig?.access !== 'public') {
  fail('Root package.json publishConfig.access must be public.');
}
if (mcpPkg.name !== '@fannyflows/mcp') {
  fail(`mcp/package.json name must be @fannyflows/mcp, got ${mcpPkg.name}`);
}
if (mcpPkg.bin?.['fanny-mcp'] !== './dist/cli.js') {
  fail('mcp/package.json must declare bin fanny-mcp -> ./dist/cli.js');
}
if (mcpPkg.bin?.['fanny-web-mcp'] !== './dist/cli.js') {
  fail(
    'mcp/package.json must declare alias bin fanny-web-mcp -> ./dist/cli.js',
  );
}
if (mcpPkg.publishConfig?.access !== 'public') {
  fail('mcp/package.json publishConfig.access must be public.');
}
if (mcpPkg.private === true) {
  fail('mcp/package.json must not be private (publishable package).');
}
if (mcpPkg.license !== 'MIT') {
  fail('mcp/package.json must declare license MIT.');
}
if (mcpPkg.homepage !== 'https://fannyflows.dev/web/') {
  fail('mcp/package.json homepage must be https://fannyflows.dev/web/.');
}
if (mcpPkg.repository?.directory !== 'mcp') {
  fail('mcp/package.json repository.directory must be mcp.');
}
if (!mcpPkg.bugs?.url) {
  fail('mcp/package.json must declare bugs.url.');
}
if (!Array.isArray(mcpPkg.keywords) || mcpPkg.keywords.length === 0) {
  fail('mcp/package.json must declare keywords.');
}
if (
  !mcpPkg.author ||
  !String(mcpPkg.author).includes('juansoilan@users.noreply.github.com')
) {
  fail('mcp/package.json author must use juansoilan@users.noreply.github.com.');
}
for (const needed of ['dist', 'README.md', 'LICENSE']) {
  if (!(mcpPkg.files ?? []).includes(needed)) {
    fail(`mcp/package.json files must include ${needed}.`);
  }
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

const rootMaps = rootPaths.filter((path) => path.endsWith('.map'));
if (rootMaps.length > 0) {
  fail(`Root npm pack must not include source maps:\n${rootMaps.join('\n')}`);
}

for (const path of rootPaths) {
  if (!/\.(?:[cm]?js)$/.test(path)) continue;
  const abs = join(root, path);
  if (await fileHasSourceMappingUrl(abs)) {
    fail(`Root pack file ${path} must not contain sourceMappingURL.`);
  }
}

const mcpPack = packJson(mcpDir);
const mcpPaths = (mcpPack.files ?? []).map((file) => file.path);
if (!mcpPaths.includes('dist/cli.js')) {
  fail('mcp npm pack must include dist/cli.js (run npm run build:mcp first).');
}
if (!mcpPaths.includes('README.md')) {
  fail('mcp npm pack must include README.md.');
}
if (!mcpPaths.includes('LICENSE')) {
  fail('mcp npm pack must include LICENSE.');
}
if (mcpPack.name !== '@fannyflows/mcp') {
  fail(`mcp npm pack name must be @fannyflows/mcp, got ${mcpPack.name}`);
}
if (!mcpPkg.bin?.['fanny-mcp']) {
  fail('mcp package.json is missing the fanny-mcp bin.');
}

const mcpMaps = mcpPaths.filter((path) => path.endsWith('.map'));
if (mcpMaps.length > 0) {
  fail(`mcp npm pack must not include source maps:\n${mcpMaps.join('\n')}`);
}

for (const path of mcpPaths) {
  if (!/\.(?:[cm]?js)$/.test(path)) continue;
  const abs = join(mcpDir, path);
  if (await fileHasSourceMappingUrl(abs)) {
    fail(`mcp pack file ${path} must not contain sourceMappingURL.`);
  }
}

console.log(
  `Pack check ok: root tarball has no mcp/ or maps (${rootPaths.length} files); ` +
    `mcp packs @fannyflows/mcp (fanny-mcp bin) with dist/cli.js (${mcpPaths.length} files).`,
);
