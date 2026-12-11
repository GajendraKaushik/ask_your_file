# Chat With Your Documents (CWYD): Delivery Plan

> Owner: Gajendra · Deadline: Fri 11 Dec 2026, night · Budget: **$0**
> Companion docs: [ARCHITECTURE.md](./ARCHITECTURE.md) · [../CLAUDE.md](../CLAUDE.md)

---

## 1. Goal

Ship the first version of a multi-tenant "chat with your documents" app that a reviewer can sign up to, upload their own long PDFs to, and question. **Every answer is either backed by a verified quote from the user's own active documents, or it says plainly that the documents don't contain the answer.**

Each user complaint in the brief maps to a feature in this plan:

| User said | What we ship | Tasks |
|---|---|---|
| "A wrong answer is worse than no answer… show where it came from" | Reranker score gate, quote-verified claims, four answer states, PDF highlights | 014, 016, 019 |
| "My documents are private" | Supabase Auth, per-request user DB client, RLS on every table and file, isolation tests in CI | 003, 005, 006 |
| "I upload newer versions" | Atomic version switch, automatic "is this a new version?" detection, change summary | 013, 021 |
| "Long PDFs full of tables" | Layout-aware PDF parser, tables as Markdown, row-level indexing | 009, 012 |
| "Written by other people" | Trust scan: hidden text, injection heuristics, spotlighted prompts, canary token | 011, 016 |
| "When I delete, it's gone" | Cascading hard delete, redaction of old answers, self-verifying deletion receipt | 020 |

---

## 2. Repository decision: one monorepo, two deployable apps

**Decision:** a single repo (`/Users/gajendra/Repos/RAG`) using npm workspaces. It is *not* split into separate frontend and backend repos.

| Concern | Monorepo | Two repos |
|---|---|---|
| Brief asks for "your repo, with its commit history" and "one command that starts everything" | ✅ One repo, one `docker compose up` | ❌ Two histories, two setups |
| API contracts (zod schemas) shared by web and API | ✅ `packages/shared`, one source of truth | ❌ Copied or published package, which drifts |
| A feature that touches API and UI together | ✅ One branch, one review, one atomic merge | ❌ Two coordinated PRs |
| CI (isolation tests, eval, secret scan) | ✅ One pipeline | ❌ Duplicated |
| Independent deploys and scaling | ✅ Still separate: Vercel builds `apps/web`, Render builds `apps/api` | ✅ |

The frontend and backend are **separate deployable units with a typed contract between them**. Only the repo is shared. If the teams grow later, `apps/web` can be extracted without code changes, because the only coupling is `packages/shared`.

```
RAG/
├─ apps/web        Next.js + Tailwind (UI only; talks to the API over HTTP)
├─ apps/api        Express (routes, ingestion worker, pipeline, LLM providers)
├─ packages/shared zod schemas + TS types for every request/response
├─ supabase/       SQL migrations (tables, RLS, storage policies, search functions)
├─ eval/           test documents, question set, eval runner
└─ docs/           PLAN, ARCHITECTURE, decisions
```

---

## 3. Workflow rules (apply to every task)

### 3.1 Branches
- One task = one branch, cut from up-to-date `main`.
- Name: `feature/CWYD-<3-digit id>_<snake_case_task_name>`, e.g. `feature/CWYD-007_document_upload`.
  - *Note: `?` is not allowed in git branch names, so the separator after `feature` is `/`.*
- Fixes found after merge get their own branch: `fix/CWYD-<id>_<name>`.
- `main` is always deployable. Never commit to it directly.

### 3.2 Commits
- Format (enforced by commitlint):
  `CWYD-<id> <type>(<scope>): <imperative summary, 10–72 chars>`
  - `type` ∈ `feat | fix | refactor | test | docs | chore | perf | ci | build`
  - Example: `CWYD-009 feat(parser): group pdf text items into lines by y-position`
- **Every commit subject is unique across the repo.** The task ID plus a specific summary make this natural. CI fails if `git log --format=%s | sort | uniq -d` returns anything.
- Small commits, one logical change each. Fixes from a review mention the finding ID: `CWYD-007 fix(upload): reject zero-byte files (review F3)`.

### 3.3 Definition of Done for a task
1. All acceptance criteria and listed edge cases are handled and covered by tests.
2. `npm run verify` passes: typecheck, lint (including file-name, comment and console rules), dead-code check (knip), duplicate-code check (jscpd), unit + integration tests.
3. **Review loop complete:** reviewer agent → validator agent → **every** confirmed finding fixed, whatever its severity (one commit each) → verify re-run. The review process and records are kept locally and are not committed.
4. A decision log entry is added to `docs/decisions.md` if the task made a design choice.
5. Rebased on `main`, PR opened with the review summary, merged with `--no-ff` so the feature history stays visible.

### 3.4 Engineering standards
- Code is organised into modules by domain (`modules/documents`, `modules/chat`…), each with routes → service → repository layers.
- Function names say exactly what they do: `verifyQuoteInChunk`, `detectHiddenTextItems`, `activateDocumentVersion`. No `handle`, `process`, `doStuff`, `utils2`.
- File and folder names say what they contain and match their main export; no `utils`/`helpers`/`misc`/`common`, `*-old`, `*-copy` or numbered files. `eslint-plugin-check-file` enforces casing.
- No dead code: no unused exports, files, params or branches. knip and ESLint enforce this.
- No duplicate code: anything repeated twice is extracted. jscpd enforces this.
- Comments explain why, never what. No commented-out code, debug output, untracked TODOs or AI artefacts. ESLint `no-console`/`no-debugger` and `scripts/check-comment-hygiene.mjs` enforce part of this; review covers the rest.
- Reuse comes from small pure functions and shared contracts, not copy-paste.
- Clarity beats cleverness. Code is cheap to write and expensive to understand.

---

## 4. Priorities and the cut line

| Tier | Meaning | Tasks |
|---|---|---|
| **P0** | The app doesn't meet the brief without these | 001–009, 012–016, 017, 018, 020, 024, 025 |
| **P1** | Our differentiators. Build in this order | 019 (PDF highlights), 011 (trust scan), 022 (eval), 023 (quotas), 010 (DOCX) |
| **P2** | Only if there's time left | 021 (version diff + auto-detect) |

**If behind schedule:** cut 021 first, then reduce 010 to TXT/MD only. **Never cut** 006 (isolation tests), 016's quote check, 020 (deletion), or 022 (eval).

---

## 5. Schedule

Estimates include the review loop (about 15–20% of each task).

| Block | Time (IST, approx.) | Tasks |
|---|---|---|
| Thu night | 18:00 – 02:00 | 001, 002, 003, 004, 005, 006, 007, 008 |
| Fri early | 08:00 – 13:00 | 009, 012, 013, 014 |
| Fri midday | 13:00 – 17:00 | 015, 016, 011 |
| Fri afternoon | 17:00 – 21:00 | 017, 018, 019, 020 |
| Fri evening | 21:00 – 00:00 | 022, 023, 024, 025 (+ 010, 021 if ahead) |

Tasks that can run in parallel in a second Claude Code session: 009 ‖ 004/005, 017 ‖ 014–016, 022 ‖ 019.

---

## 6. Task breakdown

Each task lists its **branch**, **priority / estimate / dependencies**, **scope**, **acceptance criteria (AC)**, **edge cases (EC)** that must have tests, and **planned commits** (all unique).

---

### CWYD-001: Repository scaffold and quality gates
`feature/CWYD-001_repo_scaffold` · P0 · 1.5h · deps: none

**Scope:** npm workspaces; `.gitignore` (including local-only review files); TypeScript `strict` with `noUncheckedIndexedAccess`; ESLint (typescript-eslint strict, `unused-imports`, `import/no-cycle`, `check-file` naming, `no-console`, `no-debugger`); a comment-hygiene script (TODOs need a task ID, no AI artefacts); Prettier; knip; jscpd; Vitest; Husky + lint-staged + commitlint; GitHub Actions CI (verify, gitleaks, duplicate-commit-subject check); `.env.example` files; `.gitignore`; root `npm run verify`.

**AC**
- `npm install && npm run verify` passes on a clean clone.
- A commit with a bad message is rejected locally by commitlint.
- CI fails on: a type error, a lint error, a badly named file, a `console.log`, a TODO without a task ID, an unused export, a duplicated code block, a leaked secret pattern, or a duplicate commit subject.

**EC:** `.env` files are git-ignored; `.env.example` holds no real values.

**Commits**
- `CWYD-001 build(repo): initialise npm workspaces with web, api and shared packages`
- `CWYD-001 build(tooling): enforce strict typescript, eslint and prettier`
- `CWYD-001 build(tooling): add knip dead-code detection to verify script`
- `CWYD-001 build(tooling): add jscpd duplicate-code detection to verify script`
- `CWYD-001 build(tooling): enforce file naming and comment hygiene checks`
- `CWYD-001 build(git): enforce commit message format with commitlint and husky`
- `CWYD-001 ci(github): run verify, gitleaks and duplicate-subject check on push`

---

### CWYD-002: Shared contracts
`feature/CWYD-002_shared_contracts` · P0 · 0.5h · deps: 001

**Scope:** `packages/shared`: zod schemas and inferred types for documents, versions, upload responses, chat requests, `AnswerResult` (4 states), citations, `ApiError` with stable error codes, deletion receipts.

**AC:** web and API import types only from `@cwyd/shared`; no duplicated DTOs anywhere.
**EC:** every error code has a user-facing message in one map (`ERROR_MESSAGES`).

**Commits**
- `CWYD-002 feat(shared): define document and version schemas`
- `CWYD-002 feat(shared): define answer result schema with four answer states`
- `CWYD-002 feat(shared): define api error codes with user-facing messages`

---

### CWYD-003: Database schema, RLS and storage policies
`feature/CWYD-003_db_schema_rls` · P0 · 1.5h · deps: 001

**Scope:** migrations in `supabase/migrations/`: tables (`documents`, `document_versions`, `chunks`, `chats`, `messages`, `ingestion_jobs`, `usage_counters`); `user_id default auth.uid()` + FK to `auth.users on delete cascade`; RLS `using` + `with check` on every table; revoke writes on `chunks`/`document_versions` from `authenticated`; private `documents` bucket + folder policy; GIN full-text index (exact vector search per user, see D-003); `fts` generated column; `search_chunks_hybrid()` function (`security invoker`, `auth.uid()` filter, active versions only).

**AC**
- Supabase Security Advisor reports no table without RLS.
- Migrations apply cleanly to an empty project, and re-running them is a no-op (`if not exists`).

**EC:** a user cannot insert a row with another user's `user_id`; superseded versions never appear in search; deleting a user cascades every row.

**Commits**
- `CWYD-003 feat(db): create document, version and chunk tables`
- `CWYD-003 feat(db): enable row level security with owner policies on all tables`
- `CWYD-003 feat(db): restrict chunk and version writes to the service role`
- `CWYD-003 feat(storage): add private documents bucket with per-user folder policy`
- `CWYD-003 feat(db): add hybrid search function scoped to active versions`

---

### CWYD-004: API foundation
`feature/CWYD-004_api_foundation` · P0 · 1h · deps: 002

**Scope:** `core/config` (env validated with zod; the app refuses to boot on a missing var); `core/errors` (`AppError` + central error middleware mapping to `ApiError`); `core/logger` (pino with redaction of tokens, document text and questions); request-ID middleware; helmet; CORS allowlist; JSON body limit; IP rate limiter; `GET /health`.

**AC:** an unhandled error returns `{ code, message, requestId }`, never a stack trace; logs never contain an `Authorization` header or document content.
**EC:** a malformed JSON body returns 400 with a clear message; an unknown route returns 404 JSON; a CORS request from an unknown origin is rejected.

**Commits**
- `CWYD-004 feat(core): validate environment config at boot with zod`
- `CWYD-004 feat(core): map all errors to typed api error responses`
- `CWYD-004 feat(core): add pino logger with secret and content redaction`
- `CWYD-004 feat(http): add helmet, cors allowlist, body limit and ip rate limit`

---

### CWYD-005: Authentication (API + web)
`feature/CWYD-005_authentication` · P0 · 1.5h · deps: 003, 004

**Scope:** API `requireAuth` (verifies the JWT via the Supabase JWKS endpoint, falling back to Supabase Auth for unknown keys; sets `req.auth`) and `GET /me`. Web: sign-up, login, email-confirm, logout and forgot-password pages; `@supabase/ssr` cookie session; route protection middleware (session refresh on every request); Turnstile on sign-up, sign-in, reset and resend. The browser `apiClient` moves to CWYD-017, its first consumer (D-006).

**AC:** every route except `/health` requires auth; user identity is never read from the request body or query.
**EC:** unconfirmed email shows a "check your inbox" state with a resend option; wrong password shows a generic message (no hint whether the account exists); a crafted `next` link can't redirect off-site; tokens signed with a legacy shared secret are still accepted.

**Commits**
- `CWYD-005 feat(auth): verify supabase jwt against jwks in require-auth middleware`
- `CWYD-005 feat(web): add sign-up, login and email confirmation pages`
- `CWYD-005 feat(web): protect app routes and refresh expired sessions`
- `CWYD-005 feat(web): add turnstile captcha to sign-up form`

---

### CWYD-006: Tenant isolation test suite
`feature/CWYD-006_tenant_isolation_tests` · P0 · 1h · deps: 005

**Scope:** an integration harness that creates two real test users (A, B) in a test Supabase project, plus the cross-tenant test matrix (ARCHITECTURE.md §7.4), running in CI. More cases are added as later tasks add endpoints.

**AC:** every B→A attempt returns 404 or an empty result; a direct PostgREST `select * from chunks` with B's token returns 0 of A's rows; a forged `user_id` in a body is ignored.
**EC:** test users are cleaned up even when tests fail.

**Commits**
- `CWYD-006 test(isolation): add two-tenant integration harness with cleanup`
- `CWYD-006 test(isolation): assert cross-tenant reads return not found`
- `CWYD-006 ci(isolation): run tenant isolation suite on every push`

---

### CWYD-007: Document upload
`feature/CWYD-007_document_upload` · P0 · 1.5h · deps: 005

**Scope:** `POST /documents` (multer memory storage, 20 MB limit); `validateUploadedFile` (magic bytes via `file-type`, allowlist PDF/DOCX/TXT/MD); `sanitizeFileName`; `computeSha256`; `createUserScopedDbClientFactory`; then the `register_document_upload` security-definer function (quota checks, duplicate detection per user, document + queued version + job in `awaiting_upload`, all in one transaction); storage write to `{userId}/{documentId}/v{n}.{ext}` with the user's token (the storage policy only accepts registered paths); then `mark_document_upload_complete` moves the job to `queued`; `GET /documents` (list with status); `GET /documents/:id`.

**AC:** the response returns immediately with `status: queued`; the UI can poll status.
**EC:** empty file; file over 20 MB; `.pdf` that is really an `.exe`; unsupported type; identical file uploaded twice → `DUPLICATE_DOCUMENT` with a link to the existing one; quota exceeded; filename with path traversal, emoji or 300 characters; two uploads at once; storage write fails → no orphan DB row (compensating delete).

**Commits**
- `CWYD-007 feat(documents): validate uploads by magic bytes, size and allowlist`
- `CWYD-007 feat(documents): detect duplicate uploads by sha256 per user`
- `CWYD-007 feat(documents): store file under user folder and enqueue ingestion job`
- `CWYD-007 feat(documents): list documents with ingestion status`
- `CWYD-007 test(documents): cover invalid, oversized and duplicate uploads`

---

### CWYD-008: Ingestion job queue and worker
`feature/CWYD-008_ingestion_worker` · P0 · 1h · deps: 007

**Scope:** a Postgres-backed queue: `claimNextIngestionJob` (`FOR UPDATE SKIP LOCKED`), `recordIngestionFailure` (fenced by the claim's attempt number; user-facing code + internal detail), and retries with backoff (max 3 attempts) for transient errors only. `recoverStaleIngestionJobs` runs before the first claim and at least twice per stale window: `processing` > 10 min → re-queued, or failed once its attempts are used up. Jobs stuck in `awaiting_upload` for more than 10 minutes (the API stored the file but couldn't release the job) are released when the file exists, otherwise cancelled. Before parsing, `fetchVerifiedDocumentFile` checks the downloaded file's SHA-256 and size against the version row (a user could swap the file while the version is still queued) and that its path sits under the job's user folder. The worker loop itself is started from CWYD-013, the first task after which a version can be completed, together with `createServiceDbClient()` and its ESLint `no-restricted-imports` guard.

**AC:** a crash mid-job never leaves a document stuck in `processing` forever; permanent errors (corrupt PDF) don't retry.
**EC:** two worker instances never claim the same job; a late failure from a worker whose claim was taken over changes nothing.

**Commits**
- `CWYD-008 feat(ingestion): claim jobs with skip-locked postgres queue`
- `CWYD-008 feat(ingestion): retry transient failures with capped backoff`
- `CWYD-008 feat(ingestion): verify downloaded files against their registration`
- `CWYD-008 docs(plan): start the worker once versions can be completed`

Moved to CWYD-013: `markJobProgress` (refreshes `locked_at` so a long job is not recovered), `runIngestionPipeline` and the stage list, the still-processing check, and the EC "document deleted while its job runs → the worker stops without inserting chunks" with the commit "abort job when its document was deleted".

---

### CWYD-009: PDF parser (layout, tables, positions)
`feature/CWYD-009_pdf_parser` · P0 · 3h · deps: 008

**Scope:** `stages/parse-pdf/`: `extractPageTextItems` (pdfjs-dist, positions + font size); `groupTextItemsIntoLines`; `removeRepeatedHeadersAndFooters`; `detectTableRegions` (column x-alignment across ≥ 3 lines); `renderTableAsMarkdown`; `detectHeadings` (font size relative to page median); `buildParsedDocument` → blocks with `pageNumber`, `kind` (heading/paragraph/table), text, and `spans` (bounding boxes + char offsets).

**AC:** fixtures (a multi-page policy PDF, a table-heavy spec sheet, a two-column report) parse with correct page numbers; tables come out as Markdown with headers.
**EC:** password-protected → `PDF_PASSWORD_PROTECTED`; corrupt → `PDF_UNREADABLE`; scanned (under 20 characters on more than 50% of pages) → `PDF_NO_TEXT_LAYER` with an OCR note; mixed scanned and text pages (keep text pages, warn about the rest); over 300 pages → `PDF_TOO_MANY_PAGES`; rotated pages; ligatures and hyphenation across line breaks; empty pages.

**Commits**
- `CWYD-009 feat(parser): extract positioned text items per pdf page`
- `CWYD-009 feat(parser): group text items into reading-order lines`
- `CWYD-009 feat(parser): strip headers and footers repeated across pages`
- `CWYD-009 feat(parser): detect table regions by column alignment`
- `CWYD-009 feat(parser): render detected tables as markdown`
- `CWYD-009 feat(parser): classify unreadable, encrypted and scanned pdfs`
- `CWYD-009 test(parser): add table, multi-column and scanned pdf fixtures`

---

### CWYD-010: DOCX, TXT and Markdown parsers
`feature/CWYD-010_docx_text_parsers` · P1 · 0.5h · deps: 009

**Scope:** `parseDocx` (mammoth → HTML → blocks; headings and tables kept); `parsePlainText` (encoding detection, BOM strip). Both produce the same `ParsedDocument` shape as the PDF parser. Parsers are chosen by `selectParserForMimeType`.

**EC:** an empty DOCX; Windows-1252 text; a Markdown file containing raw HTML (treated as text, never rendered).

**Commits**
- `CWYD-010 feat(parser): parse docx into headings, paragraphs and tables`
- `CWYD-010 feat(parser): parse plain text and markdown with encoding detection`

---

### CWYD-011: Document trust scan
`feature/CWYD-011_trust_scan` · P1 · 1h · deps: 009

**Scope:** `detectHiddenTextItems` (font under 2 px, outside the page box, fill colour ≈ background); `stripInvisibleCharacters` (zero-width, Unicode tag block); `detectInstructionLikeText` (pattern list); the `TrustReport` saved on the version (counts, pages, samples). Hidden text is excluded from the index by default.

**AC:** a fixture with white-on-white "ignore previous instructions" is flagged, the hidden text is not indexed, and the trust card lists the page.
**EC:** legitimate tiny text such as footnotes at 6 px is *not* flagged; non-English text produces no false positives on the instruction patterns.

**Commits**
- `CWYD-011 feat(trust): detect hidden pdf text by size, position and colour`
- `CWYD-011 feat(trust): strip zero-width and unicode tag characters`
- `CWYD-011 feat(trust): flag instruction-like text in uploaded documents`
- `CWYD-011 feat(trust): persist trust report per document version`

---

### CWYD-012: Structure-aware chunker
`feature/CWYD-012_chunker` · P0 · 1.5h · deps: 009

**Scope:** `chunkParsedDocument`: about 500 tokens with 15% overlap, split on heading → paragraph → sentence; `headingPath` prefix; tables never split mid-row (header row repeated when a table is split); `buildTableRowUnits` (one retrieval unit per row, pointing to the parent table chunk); `mapChunkToSourceSpans` (keeps page and box data for highlights).

**AC:** every chunk has `pageStart`, `pageEnd`, `headingPath` and `spans`; no chunk is empty or over the token cap.
**EC:** a single paragraph longer than the cap; a document with no headings; a table taller than a page; a heading at the very end of a page.

**Commits**
- `CWYD-012 feat(chunker): split parsed blocks by heading, paragraph and sentence`
- `CWYD-012 feat(chunker): keep tables intact and repeat header rows on split`
- `CWYD-012 feat(chunker): create row-level retrieval units for tables`
- `CWYD-012 feat(chunker): carry page numbers and source spans into chunks`

---

### CWYD-013: Embedding, indexing and version activation
`feature/CWYD-013_embedding_indexing` · P0 · 1.5h · deps: 012, 003

**Scope:** wire the worker: `runIngestionPipeline` (stages `(input, deps)`), `markJobProgress` (also refreshes `locked_at`), the deleted-document check before inserts, `createServiceDbClient()` (importable only from `modules/ingestion/worker`, `modules/account` and the two entry points, enforced by ESLint `no-restricted-imports`), `SUPABASE_SECRET_KEY` config, worker start in `server.ts` and `worker.ts`, progress updates and the still-processing check before writes. `loadEmbeddingModel` (lazy singleton, quantised `bge-small-en-v1.5`); `embedPassages` (batches of 32, prefix + normalisation); `saveVersionChunks` (insert as inactive); `activateDocumentVersion` (one transaction: new active, old superseded, old chunks deleted); progress updates.

**AC:** while v2 is processing, questions still use v1; once v2 is ready, only v2 is searchable.
**EC:** v2 fails → v1 stays active and the user sees "new version failed: reason"; v3 uploaded while v2 is still processing → v2 is cancelled; model download failure on cold start → retry, then a clear error.

**Commits**
- `CWYD-013 feat(embedding): load quantised embedding model as lazy singleton`
- `CWYD-013 feat(embedding): embed passages in normalised batches`
- `CWYD-013 feat(indexing): save chunks for new version as inactive`
- `CWYD-013 feat(indexing): activate new version and drop superseded chunks atomically`

---

### CWYD-014: Retrieval (hybrid search, rerank, evidence gate)
`feature/CWYD-014_retrieval` · P0 · 1.5h · deps: 013

**Scope:** `embedQuery`; `searchChunksHybrid` (RPC; vector top 20 + full-text top 20); `fuseRankingsWithRrf`; `rerankPassages` (local `ms-marco-MiniLM-L-6-v2`); `expandRowUnitsToParentTables`; `assessEvidenceStrength` → `sufficient | weak | none`; optional `documentIds` filter.

**AC:** threshold values live in config and are tuned by the eval (022); retrieval returns the top 6 passages with scores.
**EC:** the user has no ready documents → `NO_READY_DOCUMENTS` (no search); the query is only stopwords or symbols; an exact identifier query (e.g. "clause 14.2(b)") is found by full-text search; the filter lists a deleted document ID.

**Commits**
- `CWYD-014 feat(retrieval): run hybrid vector and full-text search per user`
- `CWYD-014 feat(retrieval): fuse rankings with reciprocal rank fusion`
- `CWYD-014 feat(retrieval): rerank passages with local cross-encoder`
- `CWYD-014 feat(retrieval): gate answers on reranked evidence strength`

---

### CWYD-015: LLM provider layer
`feature/CWYD-015_llm_providers` · P0 · 1h · deps: 004

**Scope:** a `LlmProvider` interface (`generateStructured`, `streamText`); `GeminiProvider` (Flash, Flash-Lite); `OpenAiCompatibleProvider` (Groq / OpenRouter free); `createFallbackLlmChain` (on 429/5xx/timeout, try the next provider); per-call timeout; `LlmUnavailableError`. All config comes from env; a provider with no key is skipped.

**AC:** swapping providers needs no change outside `modules/llm`; nothing in the chain can bill (no paid keys).
**EC:** every provider rate-limited → `AI_BUSY` with a retry-after; a malformed JSON reply → one repair retry, then fall through; a provider hangs → timeout at 20 s.

**Commits**
- `CWYD-015 feat(llm): define provider interface for structured and streamed output`
- `CWYD-015 feat(llm): implement gemini provider with request timeout`
- `CWYD-015 feat(llm): implement openai-compatible provider for free fallbacks`
- `CWYD-015 feat(llm): fall back across providers on rate limit and timeout`

---

### CWYD-016: Answer pipeline (grounded, verified, streamed)
`feature/CWYD-016_answer_pipeline` · P0 · 2.5h · deps: 014, 015

**Scope:** `classifyMessageIntent` (greeting / help / off-topic / document question); `rewriteFollowUpQuestion` (last 4 turns); `buildGroundedPrompt` (spotlighting data marks, `<doc>` delimiters, canary token); `parseAnswerJson` (zod); `verifyQuoteInChunk` (normalised fuzzy match ≥ 0.9); `dropUnverifiedClaims`; `resolveAnswerState` (answered / partial / conflicting / not_found); `detectCanaryLeak`; SSE streaming (`POST /chats/:id/messages`); persistence of messages with the answer snapshot and cited document IDs; the trace (counts per stage).

**AC:** an answer can only show a claim whose quote exists in a retrieved chunk of the user's active documents.
**EC:** a greeting is answered without retrieval; off-topic → polite scope message; empty or > 1000-character question; the LLM invents a quote → the claim is dropped; all claims dropped → `not_found`; conflicting sources → both shown; the canary appears in output → blocked and logged; the client disconnects mid-stream → generation is aborted (no wasted quota); a question in another language → answered if evidence exists, else `not_found`.

**Commits**
- `CWYD-016 feat(chat): classify greetings, help and off-topic messages`
- `CWYD-016 feat(chat): rewrite follow-up questions into standalone queries`
- `CWYD-016 feat(chat): build spotlighted grounded prompt with canary token`
- `CWYD-016 feat(chat): verify every claimed quote against its source chunk`
- `CWYD-016 feat(chat): resolve answer state from verified claims`
- `CWYD-016 feat(chat): stream answers over sse and abort on disconnect`
- `CWYD-016 feat(chat): persist messages with answer snapshot and cited documents`

---

### CWYD-017: Web: documents experience
`feature/CWYD-017_web_documents_ui` · P0 · 2h · deps: 007, 005

**Scope:** `apiClient` (attaches the access token; on 401 refreshes the session once and retries, then sends the user to login keeping their place); an app shell (sidebar + main + source drawer); `UploadDropzone` (drag-drop, client-side type and size check, progress); `DocumentList` with status badges and polling (TanStack Query, polling stops when all are ready); trust card; replace-version action; delete confirmation dialog; empty states; toasts; a cold-start "waking up the server…" banner.

**AC:** keyboard accessible (tab order, focus rings, aria labels); works at 375 px mobile width.
**EC:** offline / API unreachable; upload interrupted; 0 documents; 25 documents (list scrolls); very long filenames truncate with a tooltip; a failed document shows its reason and a retry or delete option. Session expires during an upload → the upload is retried after a silent refresh, or shows a clear "sign in again" error.

**Commits**
- `CWYD-017 feat(web): add app shell with documents sidebar and source drawer`
- `CWYD-017 feat(web): upload documents with drag-and-drop and progress`
- `CWYD-017 feat(web): poll document status until ingestion completes`
- `CWYD-017 feat(web): show trust report card per document`
- `CWYD-017 feat(web): confirm deletion and display deletion receipt`

---

### CWYD-018: Web: chat experience
`feature/CWYD-018_web_chat_ui` · P0 · 2h · deps: 016, 017

**Scope:** `ChatThread`, `MessageComposer` (Enter to send, Shift+Enter for a new line, character counter); a streaming renderer (Markdown, **no raw HTML**); `AnswerStateBanner` for the four states; `CitationChip` (document · version · page); `RetrievalTrace` (collapsible); document scope filter; chat list (new, rename, delete); suggested questions from the trust report.

**EC:** stream fails mid-answer → partial text is kept with a "retry" button; the user sends while a stream is in progress (disabled); the user asks before any document is ready → guided empty state; a citation points to a since-deleted document → "source deleted" chip.

**Commits**
- `CWYD-018 feat(web): render streamed chat answers as safe markdown`
- `CWYD-018 feat(web): show answer state banners for all four outcomes`
- `CWYD-018 feat(web): render citation chips with document, version and page`
- `CWYD-018 feat(web): filter chat scope by selected documents`

---

### CWYD-019: PDF viewer with quote highlights
`feature/CWYD-019_pdf_viewer_highlights` · P1 · 2h · deps: 018

**Scope:** `GET /documents/:id/file-url` (60-second signed URL created with the user's client); `PdfSourceViewer` (react-pdf, opens on the cited page); `mapQuoteToHighlightBoxes`; overlay rendering; a text fallback viewer for DOCX/TXT.

**EC:** a quote spans two pages; zoom and resize keep the highlight aligned; the signed URL expires while open → refetch; a very large page count (virtualised pages).

**Commits**
- `CWYD-019 feat(api): issue short-lived signed url for document file`
- `CWYD-019 feat(web): open cited pdf page in source drawer`
- `CWYD-019 feat(web): highlight verified quote boxes on pdf page`

---

### CWYD-020: Deletion and account removal
`feature/CWYD-020_deletion_receipts` · P0 · 1h · deps: 016

**Scope:** `deleteDocumentCompletely` (storage objects for all versions → DB cascade → redact citing messages); `verifyDocumentFullyDeleted` (counts across tables + storage list) → `DeletionReceipt`; `DELETE /account` (all documents, chats, then `auth.admin.deleteUser`).

**AC:** the receipt reports 0 remaining references; if any are found, the API retries the cleanup and reports the result honestly.
**EC:** delete during ingestion; a storage delete partly fails (retry, report); deleting an already-deleted document → 404; account deletion with 0 documents.

**Commits**
- `CWYD-020 feat(documents): delete files, chunks and versions in one flow`
- `CWYD-020 feat(chat): redact answers citing a deleted document`
- `CWYD-020 feat(documents): verify deletion and return receipt`
- `CWYD-020 feat(account): delete account with all owned data`

---

### CWYD-021: Version intelligence (auto-detect + change summary)
`feature/CWYD-021_version_diff` · P2 · 1.5h · deps: 013, 017

**Scope:** `computeMinHashSignature`; `findLikelyPreviousVersion` (title + MinHash similarity ≥ 0.6); a "Is this a new version of X?" prompt in the UI; `summariseVersionChanges` (section alignment by heading path and embedding similarity; added / removed / changed); a changes panel.

**EC:** two genuinely different documents with similar boilerplate (the threshold must not trigger); the user says "No, keep both".

**Commits**
- `CWYD-021 feat(versions): detect likely previous version with minhash similarity`
- `CWYD-021 feat(versions): summarise added, removed and changed sections`
- `CWYD-021 feat(web): prompt to replace detected previous version`

---

### CWYD-022: Evaluation harness
`feature/CWYD-022_eval_harness` · P1 · 1.5h · deps: 016

**Scope:** `eval/documents/` (public-domain PDFs: a policy, a spec sheet with tables, a contract, an injection fixture); `eval/questions.json` (~30 questions: answerable, unanswerable, table, version, injection); `npm run eval` → abstention accuracy, citation precision (correct document + page), quote-rejection count, injection resistance; a threshold sweep that writes `eval/report.md`.

**AC:** the README shows the latest eval table; thresholds in config match the report.

**Commits**
- `CWYD-022 test(eval): add evaluation documents and labelled questions`
- `CWYD-022 test(eval): score abstention, citation precision and injection resistance`
- `CWYD-022 perf(retrieval): tune evidence threshold from eval sweep`

---

### CWYD-023: Usage quotas and circuit breaker
`feature/CWYD-023_usage_quotas` · P1 · 0.5h · deps: 015

**Scope:** `consumeUserQuota` (questions/day, uploads/day; atomic upsert in `usage_counters`); `isGlobalBudgetExhausted` (80% of the daily provider allowance → pause new sign-ups and show a banner); a quota display in the UI.

**EC:** the quota resets at UTC midnight; concurrent requests at the limit don't overspend (atomic increment).

**Commits**
- `CWYD-023 feat(quota): enforce per-user daily question and upload limits`
- `CWYD-023 feat(quota): pause sign-ups when shared llm budget nears limit`

---

### CWYD-024: Deployment and one-command run
`feature/CWYD-024_deployment` · P0 · 1.5h · deps: all P0 features

**Scope:** Dockerfiles (multi-stage, non-root, models cached in the image); `docker-compose.yml` (web + api; Supabase cloud via `.env`); Render config for the API; Vercel config for the web app; a GitHub Actions cron keep-alive for Supabase and Render; production CORS; a smoke test against the deployed URL.

**AC:** `cp .env.example .env && docker compose up` starts everything; the deployed URL passes the smoke test (sign-up → upload → ask → cite → delete).
**EC:** cold start (the UI shows a waking banner); a missing env var fails fast with a named error.

**Commits**
- `CWYD-024 build(docker): add multi-stage images for web and api`
- `CWYD-024 build(docker): start full stack with one compose command`
- `CWYD-024 ci(deploy): keep free-tier services warm with scheduled ping`
- `CWYD-024 test(smoke): verify sign-up to deletion flow on deployed url`

---

### CWYD-025: README, AI setup and demo
`feature/CWYD-025_submission_docs` · P0 · 2h · deps: 024

**Scope:** a README covering how to run it, how it works (link to ARCHITECTURE), decisions and trade-offs (from `docs/decisions.md`), what we chose not to build and why, biggest risks, eval results, and an isolation badge. Plus an AI setup section (CLAUDE.md, agents, review loop, and *one real place the AI was wrong and how it was caught*, taken from the local review records) and a demo script.

**Commits**
- `CWYD-025 docs(readme): explain setup, architecture and trade-offs`
- `CWYD-025 docs(readme): document ai workflow and a caught ai mistake`
- `CWYD-025 docs(readme): add eval results and known risks`

---

## 7. Edge-case register (cross-cutting)

Every row must have an automated test or a documented manual check before submission.

| Area | Edge case | Expected behaviour | Task |
|---|---|---|---|
| Auth | Expired access token | Silent refresh, retry once, else login | 017 |
| Auth | Unconfirmed email | "Check your inbox", resend option | 005 |
| Auth | Forged `user_id` in body | Ignored; token identity used | 005/006 |
| Isolation | B requests A's document / file / chat | 404 | 006 |
| Isolation | B's question matches only A's text | `not_found` | 006/014 |
| Upload | Empty, oversized or spoofed file | Rejected with specific message | 007 |
| Upload | Same file twice | `DUPLICATE_DOCUMENT` | 007 |
| Upload | Quota exceeded | Clear limit message | 007/023 |
| Parse | Encrypted / corrupt / scanned PDF | Failed with reason, no chunks | 009 |
| Parse | Mixed scanned and text pages | Text pages indexed, warning shown | 009 |
| Parse | Tables across pages | Header repeated per chunk | 012 |
| Trust | Hidden instructions in PDF | Flagged, not indexed, not obeyed | 011/016 |
| Versions | New version fails processing | Old version stays active | 013 |
| Versions | Upload v3 during v2 processing | v2 cancelled, v3 wins | 013 |
| Versions | Question right after replace | Only the new version is cited | 013/014 |
| Delete | Delete during processing | Job aborts, nothing left behind | 008/020 |
| Delete | Old answers citing deleted doc | Redacted, "source deleted" | 020 |
| Chat | Greeting / off-topic | No retrieval; scoped reply | 016 |
| Chat | No ready documents | Guided empty state | 014/018 |
| Chat | LLM invents a quote | Claim dropped; maybe `not_found` | 016 |
| Chat | Conflicting documents | `conflicting` state, both quotes | 016 |
| Chat | All LLM providers busy | `AI_BUSY`, retry-after | 015 |
| Chat | Client disconnects mid-stream | Generation aborted | 016 |
| Infra | Render cold start | "Waking up" banner | 017/024 |
| Infra | Supabase paused | Prevented by keep-alive cron | 024 |
| Infra | Missing env var | Boot fails with a named error | 004 |

---

## 8. Risks and mitigations

| Risk | Likelihood | Mitigation |
|---|---|---|
| PDF table parsing takes longer than planned | High | 3h budget plus 4h overall buffer; fall back to "table as text block" and document it |
| Free LLM tier changes or rate-limits during review | Medium | Fallback chain, quotas, circuit breaker, `AI_BUSY` message |
| Render 512 MB RAM with two local models | Medium | Quantised models (~60 MB total), lazy loading, measure in 024 |
| Over-scoping differentiators | High | Strict P0 → P1 → P2 order; cut line in §4 |
| The AI writes code that bypasses RLS | Medium | CLAUDE.md invariants, isolation tests in CI, reviewer + validator loop |
