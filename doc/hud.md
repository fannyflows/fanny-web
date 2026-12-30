# HUD

`createHud` draws a small run overlay while a flow executes. Create it only
when the same development or feature flag that enables the runner is on.

```ts
import { createHud, createRunner, loadCatalog } from '@fannyflows/web';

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

## Flutter look

The chrome mirrors Flutter `UiFlowHud`: dark overlay painted as background
alpha (Flutter `overlaySurface` @ surface alpha, not whole-widget opacity)
(`#1A1A1A`), highlight `#2563EB`, 6px corners, a 44px bar with drag grip,
status, optional batch badge, Tools / Pause / Stop, an expandable steps
panel above the bar, and Tools with Inspect finders, Accessibility X-Ray,
Pace (Follow / Fast / Demo), and Ghost finger (Off / On). Follow shows a
collapsed live caption (`Step N/M · name`); Demo uses a lower-third
narration and a ghost finger on taps. Pause collapses the steps panel like
Flutter. Web keeps a Step control (not on Flutter) and a Finished summary
with Close / Details on narrow screens.

Flutter-only (not on web): Time Machine / filmstrip, Demo chrome-hide,
selector repair, View results / Rerun, batch issues panel.

## Pace

`pace` matches Flutter `UiFlowPace`: `fast` (default, no artificial delay),
`follow` (watchable highlight lead-in and scroll), and `demo` (longer
lead-in, action dwell, character-by-character typing, tap cue, and a
lower-third narration from the step `caption` or `name`). Pass
`paceControl: true` to show Follow / Fast / Demo in Tools. Wire
`pace: () => hud.pace` and `paceGate` into `createRunner` so the DOM driver
uses the same pace. `demoLoop: true` restarts the `run()` work while pace
is Demo; Stop ends the loop. Password values stay masked while typing.

## What it shows

The overlay lives in a Shadow DOM root, so its styles stay inside the HUD
and page styles do not restyle its controls. It stays hidden until a flow
starts, then shows:

- the current flow name and step detail (`N/M · step name`)
- the full step list (pending / running / done) when expanded
- a highlight around the current target element
- Tools (Inspect finders, Accessibility X-Ray, Pace, Ghost finger), Pause /
  Resume, Step, and Stop
- Follow live caption when the bar is collapsed
- Demo narration and ghost finger when pace is Demo
- Inspect finders: tap a control to see ranked Format 1.0 finders and copy
  as `ui.tap` / `ui.waitFor` / `ui.readText`
- Accessibility X-Ray: issue boxes for touch targets under 48px, missing
  labels, and contrast, with Touch / Label / Contrast filters
- Ghost finger: animated circle at the tap point on Follow (toggleable,
  default On) and Demo; Fast forces it off

Pause and Step hold the runner in `onStepStart` (and during pace delays).
Stop aborts the `AbortSignal` passed to the current `run()` callback. Wrap
several flows in one `run()` if Stop should cancel the whole batch.
Password values stay `***` in the result list.

When a run finishes, the HUD switches to a Finished summary: flow count,
overall status (`Passed (N steps)` when clean), and one line per flow with
its status and step counts. Close hides the HUD. On narrow viewports the
summary starts collapsed behind Details.

The controls are native buttons with Material-style icon glyphs matching
Flutter. They respond to pointer and click input, including touch on iOS
Safari, and can be reached with the keyboard. The HUD docks at the bottom
(above the safe area) on every width and adds bottom padding on the page so
content is not covered. Opening the steps list or Tools keeps that bar
where it is; the panel grows upward, stays inside the visible viewport
(including mobile browser chrome), and scrolls if the list is long.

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
