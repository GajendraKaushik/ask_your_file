# CLAUDE.md: Chat With Your Documents (CWYD)

Multi-tenant RAG app: users sign up, upload documents (PDF/DOCX/TXT/MD) and ask questions. Every answer is either backed by a server-verified quote from the user's own active documents, or it says the documents don't contain the answer. Running cost: **$0**.

Read before working: `docs/PLAN.md` (tasks, acceptance criteria, edge cases) and `docs/ARCHITECTURE.md` (structure, layering, data model). If present, `docs/CODE_REVIEW.md` holds the local review checklist.

## Stack
- Monorepo, npm workspaces: `apps/web` (Next.js App Router + Tailwind), `apps/api` (Express + TypeScript), `packages/shared` (zod schemas and types).
- Supabase (free): Auth, Postgres + pgvector with RLS, private Storage bucket. Migrations in `supabase/migrations/`.
- Local models via `@huggingface/transformers`: `bge-small-en-v1.5` embeddings (384 dims), `ms-marco-MiniLM-L-6-v2` reranker.
- LLM: free fallback chain (Gemini Flash → Flash-Lite → OpenAI-compatible free provider). **No paid API keys anywhere.**

## Commands
- `npm run dev`: web + api locally
- `npm run verify`: typecheck + lint + knip (dead code) + jscpd (duplicate code) + tests (must pass before every review and merge)
- `npm run test:isolation`: cross-tenant suite (needs the test Supabase env)
- `npm run eval`: retrieval and answer evaluation → `eval/report.md`
- `docker compose up`: full stack

## Hard rules: never break these
1. **Identity comes only from the verified JWT** (`req.auth.userId`). Never read a user ID from the body, query or params.
2. **Request paths use `createUserScopedDbClientFactory(connection)(accessToken)` only.** `createServiceDbClient()` may be imported only in `modules/ingestion/worker/` and `modules/account/`. Every worker query filters by the job's `userId`.
3. **Every new table**: `user_id uuid not null default auth.uid() references auth.users on delete cascade`, RLS enabled, `using` + `with check` owner policy. Extend the isolation test suite for every new endpoint.
4. **Other users' resources return 404**, never 403.
5. **No claim reaches the user unless `verifyQuoteInChunk` passed.** The evidence gate runs before any LLM call. Only active versions are searchable.
6. **Document text is untrusted data.** It always goes into prompts through `buildGroundedPrompt` (delimiters + spotlighting + canary). It is never rendered as HTML.
7. **Never log** tokens, document text, questions or answers. Log IDs, codes and timings.
8. **No secrets in code or git.** Env vars only; update `.env.example` with placeholder values.

## Code standards
- Module layout and layering: routes → service → repository (see ARCHITECTURE §3.1). Inject dependencies via `create*` factories.
- Function names are `verbNoun` and say exactly what they do. Booleans use `is/has/can/should`. Banned: `utils`, `helpers`, `misc`, `manager`, `process*`, `temp`, `data`.
- Small single-purpose functions (about 40 lines max), early returns, named constants with units.
- **File and folder names say what they contain** and match the main export: kebab-case for TS (`verify-quote-in-chunk.ts`), PascalCase for components (`CitationChip.tsx`), layer suffixes `*.routes.ts`, `*.service.ts`, `*.repository.ts`. Never `utils`, `helpers`, `misc`, `common`, `*-old`, `*-copy`, `new-*`, or numbered files.
- **No dead code**: no unused files, exports, params, branches, config or styles. knip must stay clean.
- **No duplicate code**: extract anything repeated twice; shared types, schemas and messages come from `@cwyd/shared`. jscpd must stay clean.
- **Comments explain why, never what.** No narrating comments, commented-out code, `console.log`/`debugger`, TODOs without a task ID (`TODO(CWYD-xxx)`), stale comments or AI artefacts.
- Reuse shared schemas, error codes (`ERROR_MESSAGES`) and UI primitives; never duplicate a DTO or error string.
- Errors: throw `AppError(code)` with codes from `@cwyd/shared`; the error middleware is the only place that formats HTTP errors.
- Tests: Vitest; no real network or LLM calls in tests (inject fakes); every edge case in PLAN for the task has a test.
- UI: every screen designs loading, empty, error, offline and cold-start states; accessible; works at 375 px.

## Git workflow
- One task = one branch: `feature/CWYD-<id>_<snake_case_name>`, cut from latest `main`.
- Commit format: `CWYD-<id> <type>(<scope>): <imperative summary>`. Types: feat, fix, refactor, test, docs, chore, perf, ci, build. **Subjects must be unique.** Review fixes reference the finding: `(review F3)`.
- **Before merging any branch, review it:** verify → independent reviewer → independent validator of each finding → fix **every** CONFIRMED finding (any severity, no exceptions; never fix REJECTED ones), one commit each → verify again. Review notes stay local and are never committed.
- Merge with `--no-ff` after rebasing on `main`. Never commit directly to `main`. Never force-push `main`.
- Do not commit or push unless asked.

## When unsure
Prefer the simpler design and write the trade-off in `docs/decisions.md`. If a change touches retrieval, prompting or thresholds, run `npm run eval` and update `eval/report.md`.
