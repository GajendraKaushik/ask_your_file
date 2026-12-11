# Decision log

Short records of design choices: what we chose, why, and what we gave up.

---

## D-001 · Comment hygiene is checked by a script, not ESLint `no-warning-comments` (CWYD-001)

**Decision:** `scripts/check-comment-hygiene.mjs` scans comments (not strings) in TS, JS, CSS and SQL files, and fails on task markers without a task id and on leftover AI/tool artefacts.

**Why:** `no-warning-comments` can only ban marker words; it can't allow `TODO(CWYD-123)` while rejecting a bare marker, and it doesn't scan SQL migrations.

**Trade-off:** one small script to maintain. Comment boundaries are found with a line-based heuristic: single-line string literals are skipped. Known gaps: a regex literal containing `//` or `/*` can be misread as a comment, and two apostrophes inside one comment hide the text between them. Review catches what the script misses.

---

## D-002 · Package lockfile is generated on first install (CWYD-001)

**Decision:** `package-lock.json` is created by the first `npm install` on a machine with registry access and committed as its own change.

**Why:** the environment where the scaffold was written had no access to the npm registry.

**Trade-off:** CI (`npm ci`) fails until the lockfile is committed.

---

## D-003 · Exact vector search scoped to the user, no HNSW index (CWYD-003)

**Decision:** `search_chunks_hybrid` computes cosine distance over the caller's active chunks only (narrowed by the `user_id` index) instead of using an approximate HNSW index.

**Why:** a user's collection is at most a few thousand chunks (25 documents), so an exact scan is fast. It also has perfect recall, and approximate indexes combined with a per-user filter are known to miss results.

**Trade-off:** cost grows linearly with one user's chunk count. Revisit when a single user can exceed ~100k chunks.

---

## D-004 · Users can read but not write ingestion-owned rows (CWYD-003)

**Decision:** `authenticated` has only `select` on `document_versions`, `chunks` and `usage_counters`, and no access at all to `ingestion_jobs` (worker-internal). Writes come from the worker (service role) or from `security definer` functions that use `auth.uid()`.

**Why:** with plain owner RLS a user could, through the public API, insert fake chunks into their own index, mark a failed version active or reset their daily quota.

The same applies to creating and deleting documents: users may only rename them (`update (title)`). Creation goes through the quota-checked upload function, and deletion through the deletion flow (CWYD-020), because a plain row delete would leave the files behind.

**Trade-off:** each user-triggered write to these tables needs a small database function.

---

## D-005 · Users can insert their own messages, including assistant ones (CWYD-003)

**Decision:** the chat API stores both the question and the verified answer with the user's own token, so `authenticated` may insert messages into its own chats. `update` on messages is revoked; redaction on document deletion runs through a `security definer` function (CWYD-020).

**Why:** routes never use the service client (CLAUDE.md rule 2). A user who calls the database directly can at most forge an "assistant" message in their own chat, visible only to themselves.

**Trade-off:** stored answers are trusted for display only; nothing downstream treats a stored assistant message as verified evidence.

---

## D-006 · The browser API client is built with its first consumer (CWYD-005 → CWYD-017)

**Decision:** CWYD-005 delivers sign-in, session refresh in middleware and API token verification. The browser `apiClient` (token attach, refresh-and-retry on 401) is built in CWYD-017, together with the expired-token edge cases.

**Why:** nothing calls the API from the browser until the documents UI exists; building the client earlier would leave unused code, which the dead-code rule forbids.

**Trade-off:** none for users; the edge case simply moves to the task that can test it end to end.

---

## D-007 · Uploads are registered first, then stored, then released (CWYD-007)

**Decision:** an upload is a three-step flow run as the user: a `security definer` function checks caps and duplicates and creates the document, a queued version and a job in `awaiting_upload`; the API stores the file at the registered path (the storage policy accepts no other path); then the job is released to `queued`. Jobs left in `awaiting_upload` are recovered by the worker (CWYD-008).

**Why:** quotas, duplicate detection and versioning happen atomically in the database, the storage bucket can't be used to bypass them, and the worker never sees a job whose file isn't there yet.

**Trade-off:** a crash between storing and releasing leaves a job waiting until the worker's recovery pass picks it up.

---

## D-008 · Known limits of the PDF text layer reader (CWYD-009)

**Decision:** two parser behaviours are accepted rather than fixed:

- a hyphen at a line break is always removed when a lower-case word follows, so a compound word broken at its own hyphen ("state-" / "owned") becomes "stateowned";
- superscript footnote markers stay attached to the word before them ("students1").

**Why:** telling a line-break hyphen from a compound hyphen needs a dictionary, and separating superscripts needs heuristics that break small caps and inline maths. Neither appears in the task's acceptance criteria.

**Trade-off:** a quote copied from the original PDF across such a line may not match exactly; the answer's quote check compares against the stored chunk text, so citations stay verifiable.

---

## D-009 · Header and footer removal needs three pages; header-less list tables stay text (CWYD-009)

**Decision:** running headers and footers are only detected when a document has at least three pages, and a block whose first column is only list markers ("1.", "a)", "•") is read as a list, not a table, even when it has no header row.

**Why:** a line repeated on one or two pages is not evidence of a running head, and removing it would drop real content such as a "Page 1 of 2" line that a user might quote. Treating a list as a table keeps numbered steps readable as text.

**Trade-off:** on documents of one or two pages a footer such as "Page 1 of 2" is kept in the text; a data table whose first column is numbered and which has no header label is read as text.
