# Format 1.0 conformance cases

JSON cases under [`cases/`](cases/) that any 1.0 runner can reuse. Each file
is a wrapper (not a bare catalog), so schema validation of shipped flows
stays separate.

| Field         | Meaning                                                 |
| ------------- | ------------------------------------------------------- |
| `id`          | Stable case id                                          |
| `description` | What the case proves                                    |
| `requires`    | Optional tags such as `"ui"` (needs a live widget tree) |
| `seed`        | Optional run seed for `$random.*`                       |
| `catalog`     | Catalog under test                                      |
| `runFlowId`   | Flow id to run (omit for catalog-only checks)           |
| `handlers`    | Stub `app.*` / `test.*` handlers for non-UI cases       |
| `expect`      | Expected outcome metadata                               |

Handler stub extras:

| Key                    | Meaning                                                          |
| ---------------------- | ---------------------------------------------------------------- |
| `echoParams`           | Return the step params as the result                             |
| `equalKeys`            | With `echoParams`, set `equal` to whether those param keys match |
| `result`               | Fixed result map                                                 |
| `throws` / `failTimes` | Forced failures                                                  |

`expect` keys:

| Key              | Meaning                                                    |
| ---------------- | ---------------------------------------------------------- |
| `catalogError`   | Catalog must be rejected (`fannyFlow` unsupported)         |
| `catalogWarning` | Catalog loads with a newer-minor warning                   |
| `schemaError`    | Catalog must fail schema checks (e.g. `equals: null`)      |
| `flow`           | `"pass"` or `"fail"`                                       |
| `stepOutcomes`   | Ordered step outcomes                                      |
| `vars`           | Final `$vars` values (from last extracts)                  |
| `errorContains`  | Substring that must appear in the run error                |
| `sameSeedRepeat` | Run twice with `seed` and require identical extracted vars |

Fanny runs these from `test/src/spec/flow_format_conformance_test.dart`.
