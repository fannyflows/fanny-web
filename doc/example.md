# Example app

Field desk lives under `examples/vanilla/`. It is the web port of the Flutter
example in [`fannyflows/fanny`](https://github.com/fannyflows/fanny)
(`example/`): login, Dashboard, Board, Schedule, Inbox, Settings, job detail,
and Site. Controls use the same identifiers as `data-testid`.

Demo credentials: `ada@field.test` / `field-note`. The app opens in dark mode
and Follow pace.

```bash
npm install
npm run example:dev
```

Open `http://127.0.0.1:4173/?fanny=1`. Fanny stays off when `?fanny=0`, and
on a production build it stays off unless the query flag is set. Vite `DEV`
also turns it on for local work.

On the login screen, **Watch Fanny work** starts Run all. **Break the app**
opens the failure lab. After sign-in, **Run automations** starts the same
batch. Run all skips hidden flows (`sign_in`, `add_job`) and flows marked
`excludeFromRunAll`.

## Flows

The 22 catalogs under `examples/vanilla/flows/dev_flows/` are copied unchanged
from the Flutter example:

```bash
npm run sync:field-desk-flows
```

Steps that need a Flutter widget type (`type`, `withinType`, `scopeType`)
report `unsupported`. `ui.screenshot` reports `unsupported` until the host
passes `captureScreenshot`.

| Id                                                          | Notes                                                                                           |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `smoke`                                                     | Reset, sign in, read the open counter. Host catalog replaces this id when the lab switch is on. |
| `sign_in` / `add_job`                                       | Hidden fragments used by other flows.                                                           |
| `finish_job`                                                | Drag into Done, `selectOption`, confirm dialog.                                                 |
| `guided_tour` / `theme_tour`                                | Tab walk and `ui.auditScreen`.                                                                  |
| `job_checklist`                                             | Loader, `icon` finder, checklist, parts order.                                                  |
| `ask_for_note` / `audit_overflow` / `cucumber_failure_demo` | Excluded from Run all.                                                                          |

## Static demo

```bash
npm run build:demo
```

That command writes a self-contained folder at `examples/vanilla/dist-demo`.
Asset URLs are relative, so the folder can be served under `/demo/web/`.
The demo build turns Fanny and the HUD on. Field desk fills the viewport
from the top (no page intro). The built `index.html` keeps the page title,
description, canonical URL, Open Graph and Twitter tags in `<head>`, plus a
`<noscript>` description for non-JS readers. `?fanny=0` still turns Fanny
off.

CI builds that folder and uploads it as the `fanny-web-demo` artifact. The
hosted copy is meant to live at
[https://fannyflows.dev/demo/web/](https://fannyflows.dev/demo/web/). This
repository does not deploy it.

## Browser check

```bash
npx playwright install chromium webkit
npm run test:e2e
```

The check starts the example and runs projects for Chromium and WebKit with
the iPhone device descriptor. It asserts the Field desk login, dark mode,
smoke flow, password masking, and Pause / Step / Stop on the phone viewport.
`npm run test:e2e:demo` builds the static demo and checks that Field desk
starts at the top of the viewport on Chromium and WebKit iPhone.

## Safety

Enable Fanny only behind a development or feature flag. The example uses
`?fanny=1` (or Vite `DEV`) and does not load the runner when the flag is off.
