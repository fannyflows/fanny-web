# Changelog

All notable changes to this project will be documented in this file.

## Unreleased

- Packaging: npm package names are `@fannyflows/web` and `@fannyflows/mcp`
  (CLI `fanny-mcp`, alias `fanny-web-mcp`); subpaths
  `@fannyflows/web/playwright` and `@fannyflows/web/mcp-bridge`.
- Packaging: npm release readiness — package metadata/author, publishable
  `@fannyflows/mcp`, SDK tarball without source maps, tag-only Trusted
  Publishing workflow, and maintainer release notes (still at `0.0.0`, not
  published).
- HUD Tools: Inspect finders, Accessibility X-Ray, and Ghost finger match
  Flutter — Tools popover layout, finder copy chips, issue overlay with
  Touch / Label / Contrast filters, and an On-by-default ghost finger for
  Follow / Demo.
- Runner summary: Export Cucumber downloads a Cucumber Messages `.ndjson`
  file for the batch, matching Flutter.
- Example: Field desk behavior matches Flutter for Record, runner return
  and Run All summary, browser Back on the runner, Fanny ask/confirm
  dialogs, login focus, inbox swipe, and board drop. The HUD running bar
  is Pause and Stop, Run All shows the batch badge, a failed run stays up
  with Failed at N plus Retry, Continue, View results, and Close, and
  Schedule Enter books the visit
- CI: the Browser flows job caches Playwright browsers, retries a stalled
  Chromium and WebKit install, and stops the install after 8 minutes
- Example: Field desk UI and host catalog match Flutter — login spacing,
  42px text buttons, 34px compact buttons, centered job loader, inbox fill,
  board dividers, centered empty-done hint, app bar title spacing and
  ellipsis, inbox line breaks, hover/press/focus, Break sheet motion,
  playlist icon on Run All, Host catalog injects
  `smoke` + `host_smoke` with the Host badge, and Settings copy for that
  switch is the Flutter EN/ES strings
- Example: the Dashboard nav icon uses the Material Symbols outlined
  `insights` path, so it shows in the bottom bar and the rail
- Example: the Field desk shell fills the window on iOS Safari, so the bottom
  bar stays on the bottom edge and extends behind the floating toolbar
- Example: the Starting demo… pill hides as soon as the HUD mounts (and on
  stop, finish, error, or navigation), matching Flutter `DemoLaunchFeedback`
- Playwright: `@fannyflows/web/playwright` runs Format 1.0 flows on a Playwright
  page with `runFannyFlow`, `runFannyCatalog`, and `loadFannyCatalog`.
  Playwright is an optional peer dependency. The adapter injects the existing
  runner and returns the same JSON and JUnit reports. CI runs the Field desk
  catalog through the adapter
- Example: Field desk flows are pinned to demo-flows `v1.0.0`
  (`examples/vanilla/demo_flows.lock`). `npm run sync:field-desk-flows -- --check`
  fails CI on drift. The Host catalog switch injects host `smoke` and
  `host_smoke` with the Host badge. `ui.screenshot` captures the page.
- HUD: runner page matches Flutter `FlowRunnerPage` — Fanny light/dark
  palette, 360px master–detail from 700px, category counts, layer and
  status filters, grouped rows, and the Run All dock. Field desk Break
  is the amber text button from the Flutter app bar
- Example: Field desk matches the Flutter example theme, navigation, and
  screens — amber accent, radius 8, Roboto, Material icons, 57px app bar,
  24px job and site titles, job header that stays on screen, login clearance
  under the start card, week chart, board layout, and Spanish lab strings
- HUD: flow list page (`createFlowRunnerPage`) behind the Fanny flag. All
  flows and Automations open Fanny’s runner (search, Record, filters, Run
  All) instead of starting the batch immediately
- Demo: Field desk fills the viewport from the top (no page intro above the
  app), matching the Flutter live demo. SEO stays in `<head>` plus a
  `<noscript>` description — no CSS-hidden copy
- MCP: `@fannyflows/mcp` stdio server and tree-shakeable `@fannyflows/web/mcp-bridge`
  page client. The page connects to a loopback WebSocket (`127.0.0.1` + token)
  when Fanny is on. Tools mirror Flutter `fanny_mcp` (`fanny_ping`,
  `fanny_outline`, `fanny_catalog`, `fanny_step`, `fanny_run`, `fanny_run_all`,
  `fanny_report`, `fanny_close`, `fanny_shot`, `fanny_recording`). Default
  read-only; `--allow-mutations` enables writes. App text is framed as
  untrusted data. `fanny_shot` uses the host `captureScreenshot` hook or
  reports unsupported
- Packaging: published `@fannyflows/web` ships `@fannyflows/web/mcp-bridge` only — no
  `bin`, no `mcp/` server files, no MCP runtime deps. Private `mcp/` package
  owns `@fannyflows/mcp` and its Node dependencies; run from the repo with
  `npm run mcp` until that package is published. CI `npm run check:pack`
  asserts the split
- Docs: [doc/mcp.md](./doc/mcp.md), [README.md](./README.md)
- Example: Field desk web port of the Flutter example, with the same screens,
  `data-testid` identifiers, credentials, dark mode, and Follow pace. The 22
  Flutter flow catalogs are vendored unchanged; `npm run sync:field-desk-flows`
  refreshes them. Flutter widget-type finders report `unsupported`.
- DOM driver: `key` and `withinKey` match `data-testid`, `icon` matches
  `data-icon`, and `ui.selectOption`, `ui.confirmDialog`, `ui.drag`,
  `ui.assertAbove`, and `ui.auditScreen` run on the page
- Docs: [doc/example.md](./doc/example.md), [doc/dom.md](./doc/dom.md),
  [doc/web-mapping.md](./doc/web-mapping.md), [README.md](./README.md)
- HUD: keep the bar anchored at the bottom (safe-area inset) when the steps
  or Tools panel opens; the panel grows upward, clamps to the visible
  viewport, and scrolls internally
- HUD: Flutter visual parity — overlay surface alpha (not widget opacity),
  near-black bar on light hosts, 280/380 bottom-right card, highlight `#2563EB`,
  bottom-docked 44px bar with Material icons, single-line name · step
  counter, steps panel with pending/running/done rows, Tools with Follow /
  Fast / Demo, Follow live caption, Demo narration and tap cue; Finished
  summary still matches Flutter’s passed/cancelled wording
- Docs: [doc/hud.md](./doc/hud.md), [README.md](./README.md)
- Pace: `pace: 'fast' | 'follow' | 'demo'` (Flutter `UiFlowPace`) with the
  same lead-in, fade, scroll, dwell, and typing timings; HUD Follow / Fast /
  Demo switch when enabled; Demo narration from step `caption` / `name`
- Docs: [doc/hud.md](./doc/hud.md), [doc/runner.md](./doc/runner.md),
  [doc/example.md](./doc/example.md), [README.md](./README.md)
- SEO: README intro and badges, package metadata, and indexable demo HTML
  with title, description, canonical, Open Graph, and Twitter tags
- Docs: [README.md](./README.md), [doc/example.md](./doc/example.md)
- HUD: after a run, show a Finished summary with each flow’s status and step
  counts; on narrow screens reserve page padding and collapse the summary
  behind Details so page content stays visible
- Docs: [doc/hud.md](./doc/hud.md), [doc/example.md](./doc/example.md)
- HUD: touch-friendly controls, a Close control after a run, top docking on
  narrow viewports with safe-area insets, and sample runs that stop the whole
  batch from one `run()` session
- Docs: [doc/hud.md](./doc/hud.md), [doc/example.md](./doc/example.md)
- HUD recorder: Record turns clicks and typing into Format 1.0 steps, shows
  the catalog for copy or download, masks password values, and can suggest
  `ui.waitFor` steps for elements that appeared
- DOM driver: `extensions.web.role` finds an element by ARIA role and
  accessible name. `extensions.web.selector` still wins when both are set
- Reports: `toJsonReport`, `toJunitReport`, and `exportToPlaywright` for a
  run result or a Format 1.0 flow
- Docs: [doc/reports.md](./doc/reports.md)
- Static demo build: `npm run build:demo` writes `examples/vanilla/dist-demo`
  with Fanny and the HUD on, relative asset paths for `/demo/web/`, and a
  short page intro
- Docs: [doc/example.md](./doc/example.md)
- Sync conformance cases and schema from the format repo: `continueOnFail`
  disables retry, `require` runs before `when` and is never retried,
  `alwaysRun` still evaluates `require`, and fractional `timeoutSeconds`
  values are accepted. DOM swipe scrolls a container whose scrollability is
  set with the `overflow` shorthand
- HUD: `createHud` overlay in a Shadow DOM root with flow name, step status,
  result list, target highlight, and pause / step / stop
- Docs: [doc/hud.md](./doc/hud.md)
- Docs: install from git while the package is unpublished; README and notes
  describe the runner, DOM driver, and example app
- Example app under `examples/vanilla/` with a format 1.0 catalog, `?fanny=1`
  gate, and Playwright Chromium checks for the sample flows
- Docs: [doc/example.md](./doc/example.md)
- DOM driver: a match is visible only when it is rendered, has a non-zero
  width and height, and is not hidden
- DOM driver: `createDomDriver` and `createRunner({ dom })` for portable
  `ui.*` actions, CSS / `data-testid` / text finders, open Shadow DOM,
  polling waits, `when.visible` / `repeat.whileVisible`, and password masking
- Docs: [doc/dom.md](./doc/dom.md); runner notes for `continueOnFail`,
  cancel drain, `when` / `repeat.whileVisible`, and flow-level `mutates`
- Flow runner: `createRunner` / `runFlow` with action registry, step outcomes
  (`success` / `failed` / `blocked` / `skipped` / `flaky`), `retry`,
  `continueOnFail`, `alwaysRun`, `when.platform`, `repeat.times`, timeouts,
  AbortSignal cancellation, and step/flow hooks
- Mutating actions via `registerAction(..., { mutates: true })` and optional
  `confirmMutatingAction`; `ui.*` actions fail as not available until DOM
- Docs: [doc/runner.md](./doc/runner.md); README run section
- Sync with format repo clarifications: `$today` / `$today.iso` local date,
  `notEmpty` trim rules, schema ban on `equals`/`notEquals` null, seeded
  `$random` same-runtime only
- Re-vendor `schema/1.0.json`; reject `equals: null` / `notEquals: null` in
  the schema walker; `check:schema` tracks the format repo canonical file
- Web mapping constants: `DEFAULT_TEST_ID_ATTRIBUTE`, Flutter-only finder
  keys, docs in [doc/web-mapping.md](./doc/web-mapping.md)
- Port eight new conformance cases (`not-empty-*`, `random-seed-deterministic`,
  `today-local-date`, `schema-equals-null-rejected`)
- Fanny Flow Format 1.0 core: `loadCatalog` / `validateCatalog` with schema
  validation and path-annotated errors
- Vendored `schema/1.0.json` plus `npm run check:schema` (CI) for
  byte-for-byte sync with the published schema
- `fannyFlow` version handling (default `1.0`, reject bad / wrong-major,
  warn on newer minor); `$schema` and unknown `extensions` ignored
- `expandFlow` for `ui.runFlow` (id prefix, `$params`, depth 5, cycles)
- `interpolate` for `$vars` / `$steps` / `$params` / `$today` / `$timestamp` /
  `$random.*` with seeded `createRandom`
- `evaluateRequire` / `evaluateExpect` / `extractFields` / `applyExtract`
- End-user docs: [doc/loading-flows.md](./doc/loading-flows.md)
- Initial TypeScript package skeleton (`@fannyflows/web` `0.0.0`)
- ESM + CJS builds with type declarations via tsup
- Vitest (jsdom), ESLint, Prettier, and GitHub Actions CI
- Placeholder host stub: `FANNY_FLOW_FORMAT_VERSION` and `createFannyWeb`
