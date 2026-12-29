# Web runtime mapping

How Fanny Flow Format 1.0 maps when a runner targets the browser. The DOM
driver implements this mapping; see [dom.md](./dom.md).

| Concern                   | Web behaviour                                                                                                    |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `identifier`              | Matches `data-testid` by default (`DEFAULT_TEST_ID_ATTRIBUTE`). Override with `WebFinderConfig.testIdAttribute`. |
| `extensions.web.selector` | CSS selector. When present on a step, it takes priority over other finders on web.                               |
| `extensions.web.role`     | ARIA role. Combined with `label` as the accessible name. A selector still wins when both are set.                |
| `ui.hideKeyboard`         | Blur the currently active element.                                                                               |
| `ui.back`                 | `history.back()`.                                                                                                |
| Flutter-only finders      | `key`, `type`, `icon`, `withinKey`, `withinType`, `scopeType` → status `"unsupported"`.                          |

```ts
import {
  DEFAULT_TEST_ID_ATTRIBUTE,
  DEFAULT_WEB_FINDER_CONFIG,
  FLUTTER_ONLY_FINDER_KEYS,
  isFlutterOnlyFinderKey,
} from 'fanny-web';

DEFAULT_WEB_FINDER_CONFIG.testIdAttribute; // 'data-testid'
isFlutterOnlyFinderKey('key'); // true
```

Full portable contract: [https://fannyflows.dev/spec/](https://fannyflows.dev/spec/)
(section **Web runtime mapping**).
