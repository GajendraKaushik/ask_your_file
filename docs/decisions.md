# Decision log

Short records of design choices: what we chose, why, and what we gave up.

---

## D-001 · Comment hygiene is checked by a script, not ESLint `no-warning-comments` (CWYD-001)

**Decision:** `scripts/check-comment-hygiene.mjs` scans comments (not strings) in TS, JS, CSS and SQL files, and fails on task markers without a task id and on leftover AI/tool artefacts.

**Why:** `no-warning-comments` can only ban marker words; it can't allow `TODO(CWYD-123)` while rejecting a bare marker, and it doesn't scan SQL migrations.

**Trade-off:** one small script to maintain. Comment boundaries are found with a line-based heuristic: single-line string literals are skipped, but a regex literal containing `//` or `/*` could be misread. It errs towards flagging, never towards missing.

---

## D-002 · Package lockfile is generated on first install (CWYD-001)

**Decision:** `package-lock.json` is created by the first `npm install` on a machine with registry access and committed as its own change.

**Why:** the environment where the scaffold was written had no access to the npm registry.

**Trade-off:** CI (`npm ci`) fails until the lockfile is committed.
