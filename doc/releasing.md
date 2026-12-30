# Releasing

Maintainer notes for publishing `@fannyflows/web` and `@fannyflows/mcp` to npm.
Neither package is published from pushes to `main`.

## Before a release

1. Keep both `package.json` and `mcp/package.json` on the same version.
2. Update `CHANGELOG.md` (move Unreleased notes into a version section).
3. Run `npm ci`, `npm ci --prefix mcp`, then `npm run lint`, `typecheck`,
   `test`, `build`, and `check:pack`.
4. Confirm `npm pack --dry-run` and `npm pack --dry-run --prefix mcp` look
   right (no `mcp/` inside the SDK tarball; MCP includes `dist`, README,
   LICENSE; no `.map` files).

## Publish

1. Commit the version bump on `main` (or a release PR) and merge.
2. Tag the release commit: `git tag vX.Y.Z` then `git push origin vX.Y.Z`.
3. The [Publish](../.github/workflows/publish.yml) workflow runs only on
   `v*.*.*` tags. It builds and tests, checks the tag against both package
   versions, then publishes both packages with npm Trusted Publishing
   (`--provenance --access public`) using the GitHub Environment `npm`.
4. Do not publish from a laptop with a long-lived npm token unless Trusted
   Publishing is unavailable.

## Packages

| Package         | Path      | Notes                                       |
| --------------- | --------- | ------------------------------------------- |
| `@fannyflows/web`     | repo root | SDK + Playwright adapter + mcp-bridge entry |
| `@fannyflows/mcp` | `mcp/`    | Stdio MCP server binary                     |
