# DOM driver

`createDomDriver` runs portable `ui.*` actions against the live page.
Enable Fanny only behind a development or feature flag.

```ts
import { createRunner, loadCatalog } from '@fannyflows/web';

const { catalog } = loadCatalog(json);
const runner = createRunner({
  enabled: import.meta.env.DEV,
  catalog,
  dom: true, // or { root, testIdAttribute, pollInterval, defaultTimeout }
});

const result = await runner.runFlow('checkout');
```

`createFannyWeb` accepts the same options.

## Finders

All listed constraints must hold (AND).

| Concern                   | Web behaviour                                                                                                                      |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `extensions.web.selector` | CSS selector. When present, it wins over other finders.                                                                            |
| `extensions.web.role`     | ARIA role, implicit or explicit. Combined with `label` as the accessible name. Ignored when a selector is present.                 |
| `identifier` / `key`      | Exact match on `data-testid` (override with `testIdAttribute`). Flutter catalogs that use `key` run unchanged.                     |
| `withinKey`               | Search descendants of the element with that `data-testid`.                                                                         |
| `icon`                    | Match `data-icon` on the element or a descendant.                                                                                  |
| `text`                    | Substring of visible text, or whole string when `exactText` is true.                                                               |
| `label`                   | `aria-label`, labelled-by, associated `<label>`, `title`, or image `alt`. With `extensions.web.role`, this is the accessible name. |
| `visible` / `enabled`     | Visible means rendered, non-zero size, and not hidden. Enabled keeps enabled matches.                                              |
| Open shadow roots         | Traversed for selectors, identifiers, and text.                                                                                    |
| Flutter-only keys         | `type`, `withinType`, `scopeType` fail with status `unsupported`.                                                                  |

Waits poll until the finder matches or `timeoutSeconds` elapses (driver
default 15s). Fractional seconds are allowed. Polling honours the step
deadline and `AbortSignal`.

## Actions

| Action                                     | Web behaviour                                                                                                               |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `ui.tap` / `ui.doubleTap` / `ui.longPress` | Activate the match (`click`, double click, hold).                                                                           |
| `ui.enterText`                             | Set the field value and fire `input` then `change` (React/Vue controlled inputs). `params.text` is the value, not a finder. |
| `ui.waitFor` / `ui.waitUntilGone`          | Poll for presence / absence.                                                                                                |
| `ui.readText`                              | Read text under the match (`textIndex` optional).                                                                           |
| `ui.scrollUntilVisible` / `ui.swipe`       | Scroll the nearest overflow container or the window.                                                                        |
| `ui.hideKeyboard`                          | `blur()` the active element.                                                                                                |
| `ui.back`                                  | `history.back()`.                                                                                                           |
| `ui.confirm` / `ui.ask`                    | Host hooks, else `window.confirm` / `window.prompt`. No step deadline.                                                      |
| `ui.screenshot`                            | Host `captureScreenshot`, otherwise status `unsupported`.                                                                   |
| `ui.auditA11y`                             | Labels, image `alt`, optional minimum target size. Contrast needs pixels and is skipped.                                    |
| `ui.selectOption`                          | Choose a native `<select>` option by visible text or value.                                                                 |
| `ui.confirmDialog`                         | Click the primary or secondary button in a visible `[role="dialog"]`.                                                       |
| `ui.drag`                                  | Drag `fromKey` onto `toKey` with pointer events.                                                                            |
| `ui.assertAbove`                           | Fail unless `key` sits above `thanKey`.                                                                                     |
| `ui.auditScreen`                           | Report `overflowCount` from document and element horizontal overflow.                                                       |

`when.visible` / `when.notVisible` and `repeat.whileVisible` use the same
finder engine.

## Password fields

Values typed into `type="password"` (or password autocomplete) fields are
masked as `***` in step results, extracts, and hooks. The field itself
still receives the real text.

## See also

- Spec: https://fannyflows.dev/spec/ (Web runtime mapping)
- [Running flows](./runner.md)
- [Web mapping](./web-mapping.md)
- [Feature flag](./feature-flag.md)
