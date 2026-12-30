# Loading and validating flows

`@fannyflows/web` loads and validates
[Fanny Flow Format 1.0](https://fannyflows.dev/spec/) catalogs, expands
`ui.runFlow`, interpolates `$` tokens, and evaluates `require` / `expect`
assertions. The step runner and DOM driver then execute those flows on the
page. See [Running flows](./runner.md) and [DOM driver](./dom.md).

## Load a catalog

```ts
import { loadCatalog, CatalogValidationError } from '@fannyflows/web';

try {
  const { catalog, version, warning } = loadCatalog(jsonStringOrObject);
  // catalog.flows is ready; version is "1.0" when fannyFlow was omitted
  if (warning) console.warn(warning);
} catch (error) {
  if (error instanceof CatalogValidationError) {
    for (const issue of error.issues) {
      console.error(`${issue.path}: ${issue.message}`);
    }
  }
  throw error;
}
```

`loadCatalog`:

1. Parses JSON when you pass a string
2. Checks `fannyFlow` (`major.minor`; missing means `1.0`; major must be `1`)
3. Validates against [schema 1.0](https://fannyflows.dev/schema/1.0.json)
4. Applies format defaults (`params: {}`, `layer: "mw"`, …)

`$schema` is ignored at runtime. Unknown `extensions` namespaces are kept on
the object. The DOM driver reads `extensions.web.selector` when present.

Use `validateCatalog(source)` when you only want the issue list (no throw).

## Expand shared flows

```ts
import { expandFlow } from '@fannyflows/web';

const main = catalog.flows.find((f) => f.id === 'checkout')!;
const runnable = expandFlow(main, catalog);
```

Every `ui.runFlow` is inlined before a run: child step ids become
`{callerId}__{childId}`, extra params become `$params`, depth is capped at 5,
and cycles are rejected.

## Interpolate and assert

```ts
import {
  interpolate,
  createRandom,
  evaluateExpect,
  evaluateRequire,
  extractFields,
  applyExtract,
} from '@fannyflows/web';

const random = createRandom(42);
const params = interpolate(step.params, {
  vars,
  steps: completedExtracts,
  timestamp,
  random,
  where: `step "${step.id}"`,
}) as Record<string, unknown>;

const blocked = evaluateRequire(step.require, {
  vars,
  steps: completedExtracts,
});
// … run action, then:
const failed = evaluateExpect(step.expect, result);
applyExtract(vars, extractFields(result, step.extract));
```

Tokens: `$vars`, `$steps[N]`, `$params`, `$today` / `$today.iso` (local
`YYYY-MM-DD`; optional `±Nd`; `.day` / `.month` / `.year` unpadded),
`$timestamp`, `$random.*` (uuid, email, int, digits, word, name — seeded and
repeatable **within this runtime**). An exact-token string keeps the value's
type; a missing value throws `InterpolationError` (except a `require` path,
which fails the rule).

`equals` / `notEquals` reject `null` in the schema; use `notEmpty: true` for
presence (trims strings; empty lists/maps fail; numbers and booleans pass).

## See also

- Spec: https://fannyflows.dev/spec/
- Schema: https://fannyflows.dev/schema/1.0.json
- [Running flows](./runner.md) — `createRunner` and step lifecycle
- [DOM driver](./dom.md) — portable `ui.*` actions on the page
- [Example app](./example.md) — sample UI and browser flows
- [Web mapping](./web-mapping.md) — DOM attribute and action defaults
- [Feature flag](./feature-flag.md) — keep Fanny gated in production
