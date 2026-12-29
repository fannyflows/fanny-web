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

## Static demo

```bash
npm run build:demo
```

That command writes a self-contained folder at `examples/vanilla/dist-demo`.
Asset URLs are relative, so the folder can be served under `/demo/web/`.
The demo build turns Fanny and the HUD on. The built `index.html` includes
the page title, description, canonical URL, Open Graph and Twitter tags,
and the intro text so the page is readable without running JavaScript.
`?fanny=0` still turns Fanny off.

CI builds that folder and uploads it as the `fanny-web-demo` artifact. The
hosted copy is meant to live at
[https://fannyflows.dev/demo/web/](https://fannyflows.dev/demo/web/). This
repository does not deploy it.

Sample catalog: `examples/vanilla/flows/catalog.json` (format 1.0).

| Flow                    | What it covers                                              |
| ----------------------- | ----------------------------------------------------------- |
| `login-open-note`       | `enterText`, `tap`, `waitFor`, `extract`, `$vars`, `expect` |
| `soft-fail-and-cleanup` | `continueOnFail`, `alwaysRun`                               |

With the flag on, the page exposes `window.fannyExample.runAll()` and a
**Run sample flows** button. The HUD appears while those flows run. Both
sample flows share one HUD `run()` session, so Stop ends the whole batch.
The static demo build starts in Demo pace with Follow / Fast / Demo on the
HUD and short step captions in the sample catalog. After a run, the HUD
shows a Finished summary for both flows. Close hides the HUD. On a
phone-sized screen the HUD docks at the top and leaves space for the page
content.

## Browser check

```bash
npx playwright install chromium webkit
npm run test:e2e
```

The check starts the example and runs projects for Chromium and WebKit with
the iPhone device descriptor. It asserts sample outcomes, password masking,
Pause / Step / Stop on the phone viewport, and that Demo pace shows
intermediate steps before the Finished summary.

## Safety

Enable Fanny only behind a development or feature flag. The example uses
`?fanny=1` (or Vite `DEV`) and does not load the runner when the flag is off.
