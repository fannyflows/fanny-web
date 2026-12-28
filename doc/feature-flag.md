# Feature flag

Fanny is a development and QA tool. Ship it only when a **development** or
**feature flag** is on so production end users never see the runner, HUD, or
any Fanny chrome.

Recommended pattern:

1. Compile Fanny out of production bundles when possible.
2. If the code ships, gate every entry point on an explicit flag that defaults
   to off.
3. Never enable Fanny from a public URL, query param, or remote config that
   regular users can flip.

The placeholder `createFannyWeb({ enabled })` option exists so hosts can wire
this gate before the engine lands.
