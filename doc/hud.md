# HUD

`createHud` draws a small run overlay while a flow executes. Create it only
when the same development or feature flag that enables the runner is on.

```ts
import { createHud, createRunner, loadCatalog } from 'fanny-web';

const { catalog } = loadCatalog(json);
const hud = createHud({
  enabled: import.meta.env.DEV,
  pace: 'demo',
  paceControl: true,
});
const runner = createRunner({
  enabled: import.meta.env.DEV,
  catalog,
  pace: () => hud.pace,
  paceGate: (signal) => hud.waitPaceGate(signal),
  dom: true,
  hooks: hud.hooks,
});

await hud.run((signal) => runner.runFlow('checkout', { signal }));
```

When `enabled` is false, `createHud` mounts nothing and `run` just calls
the work with a fresh signal.

## Pace

`pace` matches Flutter `UiFlowPace`: `fast` (default, no artificial delay),
`follow` (watchable highlight lead-in and scroll), and `demo` (longer
lead-in, action dwell, character-by-character typing, tap cue, and a
lower-third narration from the step `caption` or `name`). Pass
`paceControl: true` to show Follow / Fast / Demo on the HUD. Wire
`pace: () => hud.pace` and `paceGate` into `createRunner` so the DOM driver
uses the same pace. `demoLoop: true` restarts the `run()` work while pace
is Demo; Stop ends the loop. Password values stay masked while typing.

## What it shows

The overlay lives in a Shadow DOM root, so its styles stay inside the HUD
and page styles do not restyle its controls. It stays hidden until a flow
starts, then shows:

- the current flow name
- the current step action and status
- a compact list of step results
- a highlight around the current target element
- Pause / Resume, Step, and Stop
- optional Follow / Fast / Demo when `paceControl` is on

Pause and Step hold the runner in `onStepStart` (and during pace delays).
Stop aborts the `AbortSignal` passed to the current `run()` callback. Wrap
several flows in one `run()` if Stop should cancel the whole batch.
Password values stay `***` in the result list.

When a run finishes, the HUD switches to a Finished summary: flow count,
overall status, and one line per flow with its status and step counts
(success / failed / flaky / blocked / skipped). Close hides the HUD.
On narrow viewports the summary starts collapsed behind Details.

The controls are native buttons with large tap targets. They respond to
pointer and click input, including touch on iOS Safari, and can be reached
with the keyboard. On narrow viewports the HUD docks at the top with
safe-area insets and adds top padding on the page so content is not covered.

## Recorder

Pass `recorder: true` to show Record on the HUD. Record turns clicks into
`ui.tap` steps and typing into `ui.enterText` steps, using `identifier`,
`label`, or `text`. The generated catalog uses Format 1.0 keys only.
Password field values are written as `***` in the JSON shown for copy and
download.

After an action, the recorder can suggest `ui.waitFor` steps for
`data-testid` elements that appeared. Add waits inserts those suggestions.

```ts
const hud = createHud({ enabled: import.meta.env.DEV, recorder: true });
```

## See also

- [Running flows](./runner.md)
- [Feature flag](./feature-flag.md)
- [Example app](./example.md)
