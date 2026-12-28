# HUD

`createHud` draws a small run overlay while a flow executes. Create it only
when the same development or feature flag that enables the runner is on.

```ts
import { createHud, createRunner, loadCatalog } from 'fanny-web';

const { catalog } = loadCatalog(json);
const hud = createHud({ enabled: import.meta.env.DEV });
const runner = createRunner({
  enabled: import.meta.env.DEV,
  catalog,
  dom: true,
  hooks: hud.hooks,
});

await hud.run((signal) => runner.runFlow('checkout', { signal }));
```

When `enabled` is false, `createHud` mounts nothing and `run` just calls
the work with a fresh signal.

## What it shows

The overlay lives in a Shadow DOM root, so its styles stay inside the HUD
and page styles do not restyle its controls. It stays hidden until a flow
starts, then shows:

- the current flow name
- the current step action and status
- a compact list of step results
- a highlight around the current target element
- Pause / Resume, Step, and Stop

Pause and Step hold the runner in `onStepStart`. Stop aborts the
`AbortSignal` passed to `runFlow`. Password values stay `***` in the
result list.

The controls are native buttons and can be reached with the keyboard.

## See also

- [Running flows](./runner.md)
- [Feature flag](./feature-flag.md)
- [Example app](./example.md)
