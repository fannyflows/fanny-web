# Development

Requires Node.js 18 or newer.

```bash
npm install
npm run lint
npm run typecheck
npm run test
npm run build
```

| Script                 | Purpose                                  |
| ---------------------- | ---------------------------------------- |
| `npm run build`        | Emit ESM, CJS, and `.d.ts` under `dist/` |
| `npm run test`         | Vitest with jsdom                        |
| `npm run lint`         | ESLint                                   |
| `npm run typecheck`    | `tsc --noEmit`                           |
| `npm run format`       | Prettier write                           |
| `npm run format:check` | Prettier check                           |

The package has **no runtime dependencies** yet. The flow engine will arrive
in later PRs; keep the public surface small until then.
