# Review rules

How every branch is reviewed before it is merged into `main`. The full review records stay local; this file is the rule set they follow.

## Process

1. `npm run verify` must pass: typecheck, lint, dead-code check, duplicate-code check and tests.
2. An independent reviewer reads the diff against `main` and lists findings, each with severity and evidence.
3. A second, independent agent re-checks every finding against the code and marks it CONFIRMED, REJECTED or NEEDS_CONTEXT.
4. Every CONFIRMED finding is fixed, whatever its severity, in its own commit that cites the finding (for example `(review F3)`). Rejected findings are not fixed; the reason is recorded.
5. `npm run verify` runs again, and the fix commits are re-reviewed. Any new blocker or major finding goes back to step 3.
6. Merge only when no CONFIRMED findings are open and no NEEDS_CONTEXT items are unresolved. Use `--no-ff` after rebasing on `main`.

## Severity

| Severity | Meaning                                                                                               | Fix order |
| -------- | ----------------------------------------------------------------------------------------------------- | --------- |
| Blocker  | Security or tenant isolation, data loss, or an answer shown as verified when it is not                | 1st       |
| Major    | Wrong behaviour, an edge case the plan requires but is untested, or an architecture rule broken       | 2nd       |
| Minor    | Readability or maintenance risk: vague names, long functions, duplicated or dead code, stale comments | 3rd       |
| Nit      | Style or preference                                                                                   | 4th       |

Severity sets the order of fixes. It never decides whether a confirmed finding is fixed.

## What the reviewer checks

- **Tenant isolation (blocker):** every query is scoped to the signed-in user; other users' resources return 404; identity comes only from the verified token.
- **Answer trust (blocker):** no claim reaches the user unless its quote is found in a passage the model was given; document text is never rendered as HTML.
- **Architecture:** routes call services and services call repositories; the service database client is used only by the ingestion worker and the account module.
- **Correctness and edge cases:** each edge case in the plan has a test; the tests use fakes, not real network or model calls.
- **Naming and layout:** file names say what the file contains; banned names (`utils`, `helpers`, `misc`, `manager`) are not used.
- **Comments:** comments explain why, never what; no commented-out code, leftover logging or TODOs without a task ID.
- **Dead and duplicate code:** nothing unused, nothing repeated; the dead-code and duplicate-code checks must stay clean.
- **Errors:** errors use shared codes; the error middleware is the only place that writes HTTP error responses.
- **Git:** commit subjects follow `CWYD-<id> <type>(<scope>): <summary>` and are unique.
