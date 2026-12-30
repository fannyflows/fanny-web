# Reports

`toJsonReport` and `toJunitReport` serialize a `FlowRunResult`, or an array of
results. Password values stay `***` because the runner already masks them.

```ts
import { toJsonReport, toJunitReport, exportToPlaywright } from '@fannyflows/web';

const result = await runner.runFlow('checkout');
const json = toJsonReport(result);
const junit = toJunitReport(result);
```

The JSON report lists flow status, seed, duration, vars, and each step
outcome. JUnit writes one `<testsuite>` per flow and one `<testcase>` per
step. `failed` and `blocked` steps are failures. `skipped` steps are skipped.

## Playwright export

`exportToPlaywright(flow)` returns a Playwright test file for one Format 1.0
flow. `extensions.web.selector` wins, then `identifier` (`data-testid`),
`label`, and `text`. `ui.enterText` types `params.text`.

Actions and finders that the export cannot express become `// TODO` comments,
including Flutter-only finders, `ui.screenshot`, `ui.swipe`, and steps whose
`when`, `require`, `expect`, `extract`, or `repeat` rules are not translated.
Open the page under test yourself before the generated steps.
