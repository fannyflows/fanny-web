# Documentation

End-user overview stays in the root [README](../README.md). This folder holds
project notes that would clutter that page.

## Contents

- [Loading flows](./loading-flows.md) — catalogs, expansion, tokens, assertions
- [Running flows](./runner.md) — `createRunner`, registry, lifecycle, hooks
- [Reports](./reports.md) — JSON, JUnit, and Playwright export
- [Playwright adapter](./playwright.md) — run Format 1.0 flows from Playwright tests
- [DOM driver](./dom.md) — finders, `ui.*` actions, password masking
- [HUD](./hud.md) — run overlay, highlight, pause / step / stop
- [Example app](./example.md) — Field desk screens, vendored flows, and the static demo
- [MCP bridge](./mcp.md) — `@fannyflows/mcp` stdio server and in-page bridge client
- [Web mapping](./web-mapping.md) — `data-testid`, CSS selectors, Flutter-only finders
- [Development](./development.md) — scripts, tooling, and local checks
- [Feature flag](./feature-flag.md) — why Fanny must stay gated

## Spec

Portable Fanny Flow Format `1.0`:

- [https://fannyflows.dev/spec/](https://fannyflows.dev/spec/)
- [https://fannyflows.dev/schema/1.0.json](https://fannyflows.dev/schema/1.0.json)
- Source: [fannyflows/fanny](https://github.com/fannyflows/fanny) (`spec/`)
