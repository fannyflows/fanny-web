# Web runtime mapping

How Fanny Flow Format 1.0 maps when a runner targets the browser. The DOM
driver implements this mapping; see [dom.md](./dom.md).

| Concern                   | Web behaviour                                                                                                    |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `identifier` / `key`      | Matches `data-testid` by default (`DEFAULT_TEST_ID_ATTRIBUTE`). Override with `WebFinderConfig.testIdAttribute`. |
| `withinKey`               | Limits the search to descendants of that `data-testid`.                                                          |
| `icon`                    | Matches `data-icon` on the element or a descendant.                                                              |
| `extensions.web.selector` | CSS selector. When present on a step, it takes priority over other finders on web.                               |
| `extensions.web.role`     | ARIA role. Combined with `label` as the accessible name. A selector still wins when both are set.                |
| `ui.hideKeyboard`         | Blur the currently active element.                                                                               |
| `ui.back`                 | `history.back()`.                                                                                                |
| `ui.selectOption`         | Sets a native `<select>` (or a nested one) to the option whose text or value matches `text`.                     |
| `ui.confirmDialog`        | Clicks the primary or secondary button in a visible `[role="dialog"]`.                                           |
| `ui.drag`                 | Pointer-drags `fromKey` onto `toKey` (`data-testid`).                                                            |
| `ui.assertAbove`          | Checks that `key` sits above `thanKey`.                                                                          |
| `ui.auditScreen`          | Counts document and element horizontal overflow.                                                                 |
| Flutter-only finders      | `type`, `withinType`, `scopeType` → status `"unsupported"`.                                                      |

```ts
import {
  DEFAULT_TEST_ID_ATTRIBUTE,
  DEFAULT_WEB_FINDER_CONFIG,
  FLUTTER_ONLY_FINDER_KEYS,
  isFlutterOnlyFinderKey,
} from '@fannyflows/web';

DEFAULT_WEB_FINDER_CONFIG.testIdAttribute; // 'data-testid'
isFlutterOnlyFinderKey('type'); // true
isFlutterOnlyFinderKey('key'); // false
```

Full portable contract: [https://fannyflows.dev/spec/](https://fannyflows.dev/spec/)
(section **Web runtime mapping**).
