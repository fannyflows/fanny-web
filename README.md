# fanny-web

Run [Fanny Flow Format](https://fannyflows.dev) UI flows **inside your web
app** — the same JSON flows as the Flutter package
[`fanny`](https://pub.dev/packages/fanny).

| Status | Early development — not yet published on npm |
| ------ | -------------------------------------------- |

## Install

```bash
npm install fanny-web
```

> Not published yet. Pin a git dependency or wait for the first npm release.

## Spec

- Format: [https://fannyflows.dev/spec/](https://fannyflows.dev/spec/)
- Schema: [https://fannyflows.dev/schema/1.0.json](https://fannyflows.dev/schema/1.0.json)

## Safety

**Enable Fanny only behind a development or feature flag.** End users must
never see the runner, HUD, or any Fanny UI in production builds.

## Docs

More detail lives in [`doc/`](./doc/).

## License

[MIT](./LICENSE)
