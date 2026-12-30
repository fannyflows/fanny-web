# @fannyflows/web

[![CI](https://github.com/fannyflows/fanny-web/actions/workflows/ci.yml/badge.svg)](https://github.com/fannyflows/fanny-web/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

Fanny Web runs declarative, deterministic JSON UI flows inside your web app.
No LLM is involved, and it stays off unless a development flag is on.

Site: [https://fannyflows.dev](https://fannyflows.dev) ·
Demo: [https://fannyflows.dev/demo/web/](https://fannyflows.dev/demo/web/) ·
Spec: [https://fannyflows.dev/spec/](https://fannyflows.dev/spec/)

The same JSON flows are used by the Flutter package
[`fanny`](https://pub.dev/packages/fanny).

| Status | Early development — not yet published on npm |
| ------ | -------------------------------------------- |

## Install

```bash
npm install git+https://github.com/fannyflows/fanny-web.git
```

This package is not published on npm yet. Install it from the git repository.

## Spec

- Format: [https://fannyflows.dev/spec/](https://fannyflows.dev/spec/)
- Schema: [https://fannyflows.dev/schema/1.0.json](https://fannyflows.dev/schema/1.0.json)

## Loading and validating flows

This package loads and validates format 1.0 catalogs:

```ts
import {
  loadCatalog,
  expandFlow,
  interpolate,
  evaluateExpect,
  CatalogValidationError,
} from '@fannyflows/web';

const { catalog, warning } = loadCatalog(json);
if (warning) console.warn(warning);

const flow = expandFlow(
  catalog.flows.find((f) => f.id === 'checkout')!,
  catalog,
);
```

`loadCatalog` parses JSON, checks `fannyFlow` (default `1.0`), validates
against schema 1.0 with path-annotated errors, and applies format defaults.
Details: [doc/loading-flows.md](./doc/loading-flows.md).

## Running flows

```ts
import { createRunner, loadCatalog } from '@fannyflows/web';

const { catalog } = loadCatalog(json);
const runner = createRunner({
  enabled: import.meta.env.DEV,
  catalog,
  dom: true,
});
runner.registerAction('app.ping', async () => ({ ok: true }));
const result = await runner.runFlow('checkout');
```

The runner expands `ui.runFlow`, evaluates `require` / `when` / `expect`,
honours `retry`, `continueOnFail`, `alwaysRun`, and records step outcomes.
`toJsonReport`, `toJunitReport`, `toCucumberReport`, and `exportToPlaywright`
turn a result or a flow into a report or a Playwright test file. The runner
summary can download that Cucumber file.
Details: [doc/runner.md](./doc/runner.md), [doc/reports.md](./doc/reports.md).

## Playwright

Fanny is Playwright’s companion: write and repair flows in the app, then run
them in CI with Playwright. `@fannyflows/web/playwright` exports
`runFannyFlow(page, flow, options?)`, plus catalog and URL helpers. Playwright
is an optional peer dependency. The adapter reuses the in-page runner and
returns the same JSON and JUnit reports. It does not mount a runner grid.
Import it from tests only. Details: [doc/playwright.md](./doc/playwright.md).

## DOM driver

Pass `dom: true` (or `createDomDriver({ root, testIdAttribute })`) to run
portable `ui.*` actions on the page. `identifier` and Flutter `key` match
`data-testid` by default; `extensions.web.selector` wins when present.
`extensions.web.role` matches an ARIA role and, with `label`, the accessible
name. Password field values are masked in results and hooks.
Details: [doc/dom.md](./doc/dom.md). Mapping constants:
[doc/web-mapping.md](./doc/web-mapping.md).

## HUD

`createHud({ enabled })` shows a Flutter-aligned run HUD (grip, steps
panel, Tools with Inspect finders / Accessibility X-Ray / Pace / Ghost
finger, Pause, Stop) while a flow runs, plus step and close on web. When
a run ends it shows a Finished summary per flow. It mounts only when the
flag is on, docks at the bottom with page padding so content stays
visible. Pass `pace` / `paceControl` for Follow / Fast / Demo (default
Fast). `recorder: true` adds a recorder that turns clicks and typing into
Format 1.0 steps. Details: [doc/hud.md](./doc/hud.md).

## Example app

`examples/vanilla/` is Field desk, the web port of the Flutter example:
login, Dashboard, Board, Schedule, Inbox, Settings, job detail, and Site.
Start it with `npm run example:dev` and open `?fanny=1`. Credentials:
`ada@field.test` / `field-note`. Fanny loads only when that flag (or Vite
`DEV`) is on. Browser checks: `npm run test:e2e`. Details:
[doc/example.md](./doc/example.md).
Live demo: [https://fannyflows.dev/demo/web/](https://fannyflows.dev/demo/web/).
The 22 Field desk flows are pinned by `examples/vanilla/demo_flows.lock`
(`npm run sync:field-desk-flows -- --check`). The Host catalog switch injects
the host `smoke` flow (Host badge) and `host_smoke`, matching Flutter
`loadHostCatalog`.

## MCP bridge

`@fannyflows/mcp` is a stdio MCP server under `mcp/` (packaged for npm; not
published until a `v*.*.*` tag). Until then, run `npm run mcp` from a clone.
Agents get the same tools as Flutter `fanny_mcp`. The page loads
`@fannyflows/web/mcp-bridge` only behind the Fanny flag and connects to a loopback
WebSocket with a token. Details: [doc/mcp.md](./doc/mcp.md). Releasing:
[doc/releasing.md](./doc/releasing.md).

## Safety

**Enable Fanny only behind a development or feature flag.** End users must
never see the runner, HUD, or any Fanny UI in production builds. Pass
`enabled: true` to `createRunner` / `createFannyWeb` only when that flag is on.

## Docs

More detail lives in [`doc/`](./doc/).

## License

[MIT](./LICENSE)
