# Format 1.0 conformance cases

JSON cases under [`cases/`](cases/) that any 1.0 runner can reuse. Each file
is a wrapper (not a bare catalog), so schema validation of shipped flows
stays separate.

| Field         | Meaning                                                 |
| ------------- | ------------------------------------------------------- |
| `id`          | Stable case id                                          |
| `description` | What the case proves                                    |
| `requires`    | Optional tags such as `"ui"` (needs a live widget tree) |
| `catalog`     | Catalog under test                                      |
| `runFlowId`   | Flow id to run (omit for catalog-only checks)           |
| `handlers`    | Stub `app.*` / `test.*` handlers for non-UI cases       |
| `expect`      | Expected outcome metadata                               |

`expect` keys:

| Key              | Meaning                                            |
| ---------------- | -------------------------------------------------- |
| `catalogError`   | Catalog must be rejected (`fannyFlow` unsupported) |
| `catalogWarning` | Catalog loads with a newer-minor warning           |
| `flow`           | `"pass"` or `"fail"`                               |
| `stepOutcomes`   | Ordered step outcomes                              |
| `vars`           | Final `$vars` values (from last extracts)          |
| `errorContains`  | Substring that must appear in the run error        |

Fanny runs these from `test/src/spec/flow_format_conformance_test.dart`.
