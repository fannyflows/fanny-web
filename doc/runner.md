# Running flows

`createRunner` executes an expanded Fanny flow against an action registry.
Enable it only behind a development or feature flag.

```ts
import { createRunner, loadCatalog } from '@fannyflows/web';

const { catalog } = loadCatalog(json);

const runner = createRunner({
  enabled: import.meta.env.DEV, // or your feature flag
  catalog,
  platform: 'web',
  pace: 'fast', // or 'follow' / 'demo' (Flutter UiFlowPace)
  dom: true, // portable ui.* actions; see doc/dom.md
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
action (`repeat`) → `extract` → `expect`. A failing `require` records
`blocked`, does not run the action, and is never retried. `continueOnFail`
lets the run continue after `failed` or `blocked`; that step is not retried.
A finished run can still be `pass` when every failure had `continueOnFail`.
A `blocked` require without `continueOnFail` fails the flow, same as a
failed `ui.runFlow` expansion.

Cancel (`AbortSignal`) is checked between steps and can interrupt an
in-flight wait or action (`skipped`). Remaining `alwaysRun` steps then run
in order (their `require` / `when` still apply); cleanup errors stay on
those steps and do not stop the rest of the drain. Other leftover steps
are `skipped`.

`when.visible` and `when.notVisible` cannot both be set. `when.timeoutSeconds`
defaults to `0` (one check); a value greater than `0` polls. An unmet gate
records `skipped`. `repeat.whileVisible` interpolates the finder once and
checks it without waiting before each iteration, up to `max` (default 20).
Zero iterations is allowed; reaching `max` is not an error.

## Registry

- Unknown actions fail with a clear message naming the action.
- Without a DOM driver, portable `ui.*` actions fail as **not available**.
  Pass `dom: true` to attach the driver ([doc/dom.md](./dom.md)).
- Actions registered with `{ mutates: true }` call optional
  `confirmMutatingAction`; returning `false` fails the step.

## `mutates` and confirmation

Format 1.0 stores `mutates` only on the **flow** (boolean metadata, default
`false`). It does not define per-action `mutates` in the schema.

On web, `{ mutates: true }` on `registerAction` is a runtime option: the
runner may call `confirmMutatingAction` before that handler. Separately,
portable `ui.confirm` asks the person Yes/No and fails the step on No.

## Pace

`pace: 'fast' | 'follow' | 'demo'` (default `fast`) matches Flutter
`UiFlowPace`. Fast has no artificial delay. Follow highlights and scrolls
before actions. Demo adds dwell after visual actions, types
`ui.enterText` character by character, and pairs with the HUD narration.
Pass a getter when the HUD can change pace mid-run, and `paceGate` so
pause/step apply during those delays. `paceTimings` overrides the
millisecond budgets (useful in tests). See [HUD](./hud.md).

## Hooks

`onStepStart`, `onStepEnd`, and `onFlowEnd` receive the expanded flow and
step results. Hooks may return a promise; the runner waits for it. The HUD
uses that to pause and step. See [HUD](./hud.md).

## See also

- Spec: https://fannyflows.dev/spec/
- [Loading flows](./loading-flows.md)
- [Feature flag](./feature-flag.md)
