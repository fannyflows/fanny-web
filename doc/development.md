# Development

Requires Node.js 18 or newer.

```bash
npm install
npm ci --prefix mcp
npm run lint
npm run typecheck
npm run test
npm run build
npm run check:schema
```

| Script                 | Purpose                                               |
| ---------------------- | ----------------------------------------------------- |
| `npm run build`        | Emit ESM/CJS/`.d.ts` and build `mcp/`                 |
| `npm run test`         | Vitest (SDK + MCP server)                             |
| `npm run lint`         | ESLint                                                |
| `npm run typecheck`    | `tsc --noEmit` (root + MCP)                           |
| `npm run format`       | Prettier write                                        |
| `npm run format:check` | Prettier check                                        |
| `npm run check:schema` | Fetch published schema; compare bytes                 |
| `npm run example:dev`  | Serve the vanilla example app                         |
| `npm run build:demo`   | Static demo folder under `examples/vanilla/dist-demo` |
| `npm run test:e2e`     | Playwright Chromium / WebKit sample-flow checks       |
| `npm run mcp`          | Run `fanny-web-mcp` (after `npm run build:mcp`)       |

The SDK package has **no runtime dependencies**. The MCP server under `mcp/`
depends on `@modelcontextprotocol/sdk` and `ws` for Node only. Schema
validation is a small hand-written walker over the vendored
`schema/1.0.json`. Conformance fixtures live under `conformance/cases/`
(copied from the public format repo).
