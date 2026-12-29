# Development

Requires Node.js 18 or newer.

```bash
npm install
npm run lint
npm run typecheck
npm run test
npm run build
npm run check:schema
```

| Script                 | Purpose                                               |
| ---------------------- | ----------------------------------------------------- |
| `npm run build`        | Emit ESM, CJS, and `.d.ts` under `dist/`              |
| `npm run test`         | Vitest with jsdom (offline)                           |
| `npm run lint`         | ESLint                                                |
| `npm run typecheck`    | `tsc --noEmit`                                        |
| `npm run format`       | Prettier write                                        |
| `npm run format:check` | Prettier check                                        |
| `npm run check:schema` | Fetch published schema; compare bytes                 |
| `npm run example:dev`  | Serve the vanilla example app                         |
| `npm run build:demo`   | Static demo folder under `examples/vanilla/dist-demo` |
| `npm run test:e2e`     | Playwright Chromium sample-flow checks                |

The package has **no runtime dependencies**. Schema validation is a small
hand-written walker over the vendored `schema/1.0.json`. Conformance fixtures
live under `conformance/cases/` (copied from the public format repo).
