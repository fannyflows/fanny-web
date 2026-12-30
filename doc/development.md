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
npm run check:pack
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
| `npm run check:pack`   | `npm pack --dry-run`: SDK has no `mcp/`; MCP has bin  |
| `npm run example:dev`  | Serve the vanilla example app                         |
| `npm run build:demo`   | Static demo folder under `examples/vanilla/dist-demo` |
| `npm run test:e2e`     | Build the adapter, then Chromium / WebKit checks      |
| `npm run mcp`          | Run `fanny-mcp` (after `npm run build:mcp`)       |

The SDK package has **no runtime dependencies** and does not ship `mcp/` or a
`fanny-mcp` bin (alias `fanny-web-mcp`). The package under `mcp/` (`@fannyflows/mcp`) owns
`@modelcontextprotocol/sdk`, `ws`, `zod`, and the CLI. Schema validation is a
small hand-written walker over the vendored `schema/1.0.json`. Conformance
fixtures live under `conformance/cases/` (copied from the public format repo).
See [releasing.md](./releasing.md) for npm publish steps.
