# Example app

A tiny Vite + vanilla TypeScript app lives under `examples/vanilla/`. It has
a login form (including a password field), a note list, and a detail view.
Controls carry `data-testid` attributes.

```bash
npm install
npm run example:dev
```

Open `http://127.0.0.1:4173/?fanny=1`. Fanny stays off when `?fanny=0`, and
on a production build it stays off unless the query flag is set. Vite `DEV`
also turns it on for local work.

Sample catalog: `examples/vanilla/flows/catalog.json` (format 1.0).

| Flow                    | What it covers                                              |
| ----------------------- | ----------------------------------------------------------- |
| `login-open-note`       | `enterText`, `tap`, `waitFor`, `extract`, `$vars`, `expect` |
| `soft-fail-and-cleanup` | `continueOnFail`, `alwaysRun`                               |

With the flag on, the page exposes `window.fannyExample.runAll()` and a
**Run sample flows** button. The HUD appears while those flows run.

## Browser check

```bash
npx playwright install chromium
npm run test:e2e
```

The check starts the example, runs the sample flows in Chromium, and asserts
the recorded outcomes. Password values must stay masked.

## Safety

Enable Fanny only behind a development or feature flag. The example uses
`?fanny=1` (or Vite `DEV`) and does not load the runner when the flag is off.
