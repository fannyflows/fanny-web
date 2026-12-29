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
`AbortSignal` passed to the current `run()` callback. Wrap several flows in
one `run()` if Stop should cancel the whole batch. Password values stay
`***` in the result list.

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
