# Running flows

`createRunner` executes an expanded Fanny flow against an action registry.
Enable it only behind a development or feature flag.

```ts
import { createRunner, loadCatalog } from 'fanny-web';

const { catalog } = loadCatalog(json);

const runner = createRunner({
  enabled: import.meta.env.DEV, // or your feature flag
  catalog,
  platform: 'web',
});

runner.registerAction('app.ping', async () => ({ ok: true }));
runner.registerAction('app.save', async (params) => ({ saved: params.id }), {
  mutates: true,
});

const result = await runner.runFlow('checkout', {
  signal: controller.signal, // optional cancellation
});

console.log(
  result.status,
  result.steps.map((s) => s.outcome),
);
```

## Lifecycle

Each step records one outcome: `success`, `failed`, `blocked`, `skipped`, or
`flaky` (success after `retry`). After an unhandled `failed` / `blocked`, the
run stops, remaining non-`alwaysRun` steps are `skipped`, and every
`alwaysRun` step still executes. `continueOnFail` keeps going after a failure.

Order inside a step: `require` → `when` → interpolate params → deadline →
action (`repeat`) → `extract` → `expect`.

## Registry

- Unknown actions fail with a clear message naming the action.
- Portable `ui.*` actions are not implemented yet and fail as **not available**
  (DOM driver comes next).
- Actions registered with `{ mutates: true }` call optional
  `confirmMutatingAction`; returning `false` fails the step.

## Hooks

`onStepStart`, `onStepEnd`, and `onFlowEnd` are for a future HUD or logger.
They receive the expanded flow and step results.

## See also

- Spec: https://fannyflows.dev/spec/
- [Loading flows](./loading-flows.md)
- [Feature flag](./feature-flag.md)
