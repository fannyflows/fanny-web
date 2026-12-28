# fanny-web

Run [Fanny Flow Format](https://fannyflows.dev) UI flows **inside your web
app** — the same JSON flows as the Flutter package
[`fanny`](https://pub.dev/packages/fanny).

| Status | Early development — not yet published on npm |
| ------ | -------------------------------------------- |

## Install

```bash
npm install fanny-web
```

> Not published yet. Pin a git dependency or wait for the first npm release.

## Spec

- Format: [https://fannyflows.dev/spec/](https://fannyflows.dev/spec/)
- Schema: [https://fannyflows.dev/schema/1.0.json](https://fannyflows.dev/schema/1.0.json)

## Loading and validating flows

This package ships the portable **core** of format 1.0 (no DOM runner yet):

```ts
import {
  loadCatalog,
  expandFlow,
  interpolate,
  evaluateExpect,
  CatalogValidationError,
} from 'fanny-web';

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
import { createRunner, loadCatalog } from 'fanny-web';

const { catalog } = loadCatalog(json);
const runner = createRunner({ enabled: import.meta.env.DEV, catalog });
runner.registerAction('app.ping', async () => ({ ok: true }));
const result = await runner.runFlow('checkout');
```

The runner expands `ui.runFlow`, evaluates `require` / `when` / `expect`,
honours `retry`, `continueOnFail`, `alwaysRun`, and records step outcomes for
later reporting. Portable `ui.*` actions are not available until the DOM
driver lands. Details: [doc/runner.md](./doc/runner.md).

## Web mapping (preview)

Format 1.0 defines how portable finders and a few actions map to the DOM
(`identifier` → `data-testid` by default, `extensions.web.selector`,
`ui.hideKeyboard` / `ui.back`). This package exports the typed defaults
(`DEFAULT_TEST_ID_ATTRIBUTE`, `FLUTTER_ONLY_FINDER_KEYS`, …) for hosts to
wire; the DOM driver itself is not included yet.
See [doc/web-mapping.md](./doc/web-mapping.md).

## Safety

**Enable Fanny only behind a development or feature flag.** End users must
never see the runner, HUD, or any Fanny UI in production builds. Pass
`enabled: true` to `createRunner` / `createFannyWeb` only when that flag is on.

## Docs

More detail lives in [`doc/`](./doc/).

## License

[MIT](./LICENSE)
