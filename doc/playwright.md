# Playwright adapter

Fanny is Playwright’s companion. Flows are written, shown, and repaired in
the app. Playwright runs those same Format 1.0 flows in CI.

The adapter does not add a runner grid or visual regression. It drives the
page you already opened, returns the same JSON and JUnit reports as the
in-app runner, and stays out of production bundles.

## Install

Playwright is an optional peer dependency:

```bash
npm install -D playwright
```

```ts
import {
  runFannyFlow,
  runFannyCatalog,
  loadFannyCatalog,
} from '@fannyflows/web/playwright';
```

Build the package first when you run from a clone (`npm run build`).

## Run a flow

```ts
import { test, expect } from '@playwright/test';
import { runFannyFlow } from '@fannyflows/web/playwright';
import catalog from './flows.json';

test('checkout', async ({ page }) => {
  await page.goto('/login');
  const run = await runFannyFlow(page, 'checkout', { catalog, pace: 'fast' });
  expect(run.result.status).toBe('pass');
  expect(run.report.format).toBe('fanny-web-report');
  expect(run.junit).toContain('<testsuite');
});
```

`runFannyFlow(page, flow, options?)` accepts a flow object or a flow id.
An id needs `options.catalog`.

The adapter injects the existing Fanny runner and DOM driver into the page.
Finders, `expect`, `retry`, and `ui.runFlow` behave the same as in the app.
`ui.screenshot` uses Playwright’s page screenshot.

## Catalog and URL

```ts
const catalog = await loadFannyCatalog('https://example.test/flows.json');
const run = await runFannyCatalog(page, catalog);
```

`runFannyCatalog` also accepts the URL directly. It skips hidden flows and
flows marked `excludeFromRunAll`. Pass `includeAll: true` to run every flow.
The URL must return a Format 1.0 catalog (`{ "flows": [ ... ] }`).

## App actions

Portable `ui.*` actions run through the DOM driver. App actions such as
`app.resetBoard` must be registered on the page before the flow runs:

```ts
window.fannyPlaywrightHost = {
  registerActions(runner) {
    runner.registerAction('app.resetBoard', async () => {
      // reset your app
      return { ok: true };
    });
  },
  resolveL10n(key) {
    return strings[key];
  },
  reset() {
    // optional, called before each flow
  },
};
```

Install that host only behind your development or test flag. Do not expose
Fanny, the adapter, or this host to end users.

## Reports

Each call returns `result` (`FlowRunResult`), `report` (`JsonReport`),
`json`, and `junit`. Password values stay masked.

## Safety

Call the adapter from Playwright tests. Do not import `@fannyflows/web/playwright`
from the production app, and do not turn the in-app runner on for end users.
See [feature-flag.md](./feature-flag.md).
