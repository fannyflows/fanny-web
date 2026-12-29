# Feature flag

Fanny is a development and QA tool. The package includes a flow runner, a
DOM driver, and a HUD. Ship them only when a **development** or **feature
flag** is on so production end users never see the runner, HUD, or any Fanny
chrome.

Recommended pattern:

1. Compile Fanny out of production bundles when possible.
2. If the code ships, gate every entry point on an explicit flag that defaults
   to off.
3. Never enable Fanny from a public URL, query param, or remote config that
   regular users can flip.

Pass `enabled: true` to `createRunner` / `createFannyWeb` only when that
flag is on. The [example app](./example.md) uses `?fanny=1` for local work;
keep that kind of switch out of production.

The public demo build is the exception: `npm run build:demo` turns Fanny and
the HUD on so visitors can run the sample flows. That build is only for the
hosted demo, not for an app release.
