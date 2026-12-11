# CWYD: Architecture

> Companion docs: [PLAN.md](./PLAN.md) · [../CLAUDE.md](../CLAUDE.md)
> Diagrams are Mermaid and render on GitHub.

---

## 1. Goals and non-goals

**Goals**
1. **Trustworthy answers.** Every claim shown to the user carries a quote that the server has verified exists in the user's own, currently active document. Otherwise the app says the documents don't contain the answer.
2. **Hard tenant isolation.** The database, not application code, is the final authority on who can read what.
3. **Correct versioning.** Answers never come from a superseded version.
4. **Real-world documents.** Long PDFs, tables, and documents written by untrusted third parties.
5. **Real deletion.** Deletion removes everything derived from a document, and the app proves it.
6. **$0 running cost**, with a design that scales without rewrites.

**Non-goals (v1), documented in the README**
OCR for scanned PDFs · sharing documents between users · spreadsheets and images · cross-document analytics · a paid-model quality tier · admin dashboard.

---

## 2. System context

```mermaid
flowchart TB
  user([User browser])
  subgraph Vercel["Vercel (free)"]
    web[Next.js web app<br/>UI only]
  end
  subgraph Render["Render (free)"]
    api[Express API<br/>routes + services]
    worker[Ingestion worker<br/>in-process on free tier]
    models[Local models<br/>embedder + reranker]
  end
  subgraph Supabase["Supabase (free)"]
    auth[Auth<br/>users, JWTs]
    pg[(Postgres + pgvector<br/>RLS on every table)]
    store[(Storage<br/>private bucket)]
  end
  llm[LLM fallback chain<br/>Gemini Flash → Flash-Lite → free backup]

  user --> web
  web -- sign-in / session --> auth
  web -- HTTPS + Bearer JWT --> api
  api --> models
  worker --> models
  api -- user-scoped client --> pg
  api -- user-scoped client --> store
  worker -- service client, explicit user_id --> pg
  worker --> store
  api -- selected passages only --> llm
```

**Trust boundaries**
- Browser ↔ API: the JWT is the only identity. The body and query never carry identity.
- API ↔ Postgres: queries run *as the user* (RLS applies). The only service-role access is in the worker.
- API ↔ LLM: only the top passages for one question leave our infrastructure. Document text is never sent for embedding.
- Document content ↔ model: document text is **untrusted data**, never instructions.

---

## 3. Repository layout

```
RAG/
├─ apps/
│  ├─ api/
│  │  └─ src/
│  │     ├─ core/                     # cross-cutting, no business logic
│  │     │  ├─ config/                # loadConfig(): zod-validated env
│  │     │  ├─ errors/                # AppError, errorToApiResponse, error middleware
│  │     │  ├─ logger/                # pino instance with redaction paths
│  │     │  ├─ http/                  # requestId, rateLimit, cors, security headers
│  │     │  └─ supabase/              # createUserScopedDbClientFactory, createServiceDbClient
│  │     ├─ modules/
│  │     │  ├─ auth/                  # requireAuth middleware
│  │     │  ├─ documents/             # upload, list, get, file-url, delete
│  │     │  │  ├─ documents.routes.ts
│  │     │  │  ├─ documents.service.ts
│  │     │  │  ├─ documents.repository.ts
│  │     │  │  ├─ upload-validation.ts
│  │     │  │  └─ deletion.service.ts
│  │     │  ├─ ingestion/
│  │     │  │  ├─ queue/              # claimNextIngestionJob, recoverStaleIngestionJobs
│  │     │  │  ├─ worker/             # startIngestionWorker, runIngestionPipeline
│  │     │  │  └─ stages/             # pure, independently tested stages
│  │     │  │     ├─ parse-pdf/
│  │     │  │     ├─ parse-docx/
│  │     │  │     ├─ parse-text/
│  │     │  │     ├─ trust-scan/
│  │     │  │     ├─ chunk/
│  │     │  │     ├─ embed/
│  │     │  │     └─ index-version/
│  │     │  ├─ retrieval/             # searchChunksHybrid, fuseRankingsWithRrf, rerankPassages
│  │     │  ├─ chat/                  # chats CRUD, answer pipeline, SSE
│  │     │  │  └─ answer/             # classify, rewrite, prompt, verify, resolve state
│  │     │  ├─ llm/                   # LlmProvider, providers/, createFallbackLlmChain
│  │     │  ├─ quota/                 # consumeUserQuota, isGlobalBudgetExhausted
│  │     │  └─ account/               # deleteAccount
│  │     ├─ app.ts                    # buildApp(): composes middleware + routers
│  │     ├─ server.ts                 # HTTP entry (starts worker in-process on free tier)
│  │     └─ worker.ts                 # standalone worker entry (for scaling)
│  └─ web/
│     └─ src/
│        ├─ app/                      # Next.js App Router pages (thin)
│        │  ├─ (auth)/login, signup, confirm, reset
│        │  └─ (app)/chat/[chatId]
│        ├─ features/                 # feature folders own components + hooks + api calls
│        │  ├─ auth/
│        │  ├─ documents/             # UploadDropzone, DocumentList, TrustCard, DeleteDialog
│        │  ├─ chat/                  # ChatThread, MessageComposer, AnswerStateBanner, CitationChip
│        │  └─ source-viewer/         # PdfSourceViewer, TextSourceViewer
│        ├─ components/ui/            # design-system primitives (Button, Dialog, Badge…)
│        └─ lib/                      # supabaseBrowserClient, apiClient, queryClient
├─ packages/shared/src/               # zod schemas, error codes, AnswerResult, DeletionReceipt
├─ supabase/migrations/               # ordered SQL: tables → RLS → storage → functions
├─ eval/                              # documents, questions.json, runEval.ts, report.md
└─ docs/                              # PLAN, ARCHITECTURE, decisions.md
```

### 3.1 Layering and dependency rules (enforced in review; `import/no-cycle` in lint)

```
routes  →  service  →  repository  →  db client
   │          │
   │          └──→ other modules' services (never their repositories)
   └──→ shared schemas (validate input / shape output)
```

| Layer | May do | Must not do |
|---|---|---|
| `*.routes.ts` | Parse and validate HTTP input with shared zod schemas, call one service, map the result to a response | Business logic, DB access |
| `*.service.ts` | Business rules, orchestration, call repositories and other services | Touch `req`/`res`; build SQL |
| `*.repository.ts` | Data access through the DB client it is given | Decide business rules; create its own client |
| `ingestion/stages/*` | Pure transformation `input → output` | I/O (except `embed` and `index-version`, which receive their dependencies as arguments) |
| `core/*` | Generic infrastructure | Import from `modules/*` |

- **Dependency injection over imports:** services receive the DB client and providers as parameters (`createDocumentsService({ db, storage, quota })`). Tests pass fakes; there is no global mutable state.
- **The service-role client** is importable only from `modules/ingestion/worker/` and `modules/account/`. A lint rule (`no-restricted-imports`) enforces this.

### 3.2 Naming conventions

| Kind | Convention | Examples |
|---|---|---|
| Functions | `verbNoun`, saying exactly what happens | `verifyQuoteInChunk`, `activateDocumentVersion`, `detectHiddenTextItems` |
| Booleans | `is/has/can/should` | `isGlobalBudgetExhausted`, `hasReadyDocuments` |
| Factories | `create*` | `createFallbackLlmChain`, `createUserScopedDbClientFactory` |
| Files | kebab-case; one main export | `verify-quote-in-chunk.ts` |
| React components | PascalCase, noun | `CitationChip`, `AnswerStateBanner` |
| Hooks | `use*` + what they return | `useDocumentsWithStatus` |
| Constants | SCREAMING_SNAKE | `MAX_UPLOAD_BYTES`, `EVIDENCE_THRESHOLD` |

Banned names (functions, files and folders): `utils`, `helpers`, `misc`, `common`, `data`, `handle*` (except Express handlers), `process*`, `manager`, `temp`, `*-old`, `*-copy`, `new-*`, numbered names (`index2.ts`).

Files: name says what the file contains and matches its main export; tests sit next to their file with the same name + `.test.ts`; migrations are numbered with a descriptive name (`0003_enable_rls_on_document_tables.sql`). Enforced by `eslint-plugin-check-file` and review.

---

## 4. Data model

```mermaid
erDiagram
  AUTH_USERS ||--o{ DOCUMENTS : owns
  DOCUMENTS ||--o{ DOCUMENT_VERSIONS : has
  DOCUMENT_VERSIONS ||--o{ CHUNKS : contains
  DOCUMENT_VERSIONS ||--o| INGESTION_JOBS : processed_by
  AUTH_USERS ||--o{ CHATS : owns
  CHATS ||--o{ MESSAGES : contains
  AUTH_USERS ||--o{ USAGE_COUNTERS : tracks

  DOCUMENTS {
    uuid id PK
    uuid user_id FK
    text title
    timestamptz created_at
  }
  DOCUMENT_VERSIONS {
    uuid id PK
    uuid document_id FK
    uuid user_id FK
    int version_number
    text storage_path
    text sha256
    text mime_type
    bigint byte_size
    int page_count
    text status "queued|processing|ready|failed|superseded|cancelled"
    text failure_code
    int progress_percent
    bool is_active "only when status = ready"
    jsonb trust_report
    jsonb change_summary
  }
  CHUNKS {
    uuid id PK
    uuid version_id FK
    uuid document_id FK
    uuid user_id FK
    uuid parent_chunk_id "row unit to parent table"
    int chunk_index
    text kind "text|table|table_row"
    text content
    text heading_path
    int page_start
    int page_end
    jsonb spans "page boxes + char offsets"
    vector embedding "384"
    tsvector fts "generated"
  }
  INGESTION_JOBS {
    uuid id PK
    uuid version_id FK
    uuid user_id FK
    text status "awaiting_upload|queued|processing|done|failed|cancelled"
    int attempts
    text last_error "worker-only"
    timestamptz run_after
    timestamptz locked_at
  }
  CHATS {
    uuid id PK
    uuid user_id FK
    text title
  }
  MESSAGES {
    uuid id PK
    uuid chat_id FK
    uuid user_id FK
    text role
    text content
    jsonb answer "AnswerResult snapshot"
    uuid_array cited_document_ids
  }
  USAGE_COUNTERS {
    uuid user_id PK
    date usage_day PK
    int questions
    int uploads
  }
```

Notes
- `user_id` is **denormalised onto every table**, so each RLS policy is a single indexed equality check. Composite foreign keys (`(document_id, user_id) → documents (id, user_id)` and so on) guarantee a child row always has the same owner as its parent.
- A partial unique index guarantees **at most one active version per document**: `unique (document_id) where is_active`.
- Vector search is **exact** over the caller's active chunks (filtered by the indexed `user_id`), not an HNSW index: per-user collections are small, exact search has perfect recall, and filtered HNSW is known to lose results. See D-003. `chunks.fts` uses a GIN index.
- Messages keep a snapshot of the answer (so old chats render without re-running anything) and the list of `cited_document_ids`. Deleting a document redacts every message whose `cited_document_ids` contains it (GIN-indexed).
- Users can only **read** versions, chunks, jobs and usage counters. Those rows are written by the worker or by `security definer` functions, so a user cannot plant chunks, flip a version to active or reset a quota.

---

## 5. Ingestion pipeline

```mermaid
sequenceDiagram
  autonumber
  participant W as Web
  participant A as API (documents)
  participant S as Storage
  participant DB as Postgres
  participant K as Worker
  W->>A: POST /documents (file, JWT)
  A->>A: validateUploadedFile (magic bytes, size, allowlist)<br/>computeSha256, duplicate + quota check
  A->>S: put {userId}/{docId}/v{n}.ext
  A->>DB: insert document + version(queued) + job
  A-->>W: 202 { documentId, status: queued }
  loop poll every 2s
    W->>A: GET /documents
  end
  K->>DB: claimNextIngestionJob (SKIP LOCKED)
  K->>S: download file
  K->>K: parse → trust-scan → chunk → embed
  K->>DB: saveVersionChunks (inactive)
  K->>DB: activateDocumentVersion (one transaction)
  K->>DB: job done, version ready
```

**Stage contract:** each stage is a function `(input, deps) => Promise<output>` with typed input and output. `runIngestionPipeline` runs them in order, updates progress between stages, and maps thrown `IngestionError(code)` values to user-facing failure reasons. Adding a stage, such as OCR later, means adding one function and one line in the pipeline list.

**Failure policy**

| Error | Retry? | User sees |
|---|---|---|
| Encrypted / corrupt / scanned / too many pages | No | Specific reason + suggestion |
| Storage or DB transient error | Yes, ×3 with backoff | "Processing…" then success or a generic failure |
| Document deleted mid-job | No | Nothing (job silently cancelled) |
| Newer version uploaded mid-job | No | Older job cancelled; newer one proceeds |

---

## 6. Query pipeline

```mermaid
sequenceDiagram
  autonumber
  participant W as Web
  participant C as API (chat)
  participant R as Retrieval
  participant L as LLM chain
  participant DB as Postgres
  W->>C: POST /chats/:id/messages (question, JWT) [SSE]
  C->>C: consumeUserQuota, classifyMessageIntent
  alt greeting / help / off-topic
    C-->>W: templated reply (no retrieval)
  else document question
    C->>L: rewriteFollowUpQuestion (if history)
    C->>R: retrieveEvidence(question, scope)
    R->>DB: searchChunksHybrid (RLS + auth.uid + active only)
    R->>R: fuseRankingsWithRrf → rerankPassages → assessEvidenceStrength
    alt evidence = none
      C-->>W: not_found + closest passages (no LLM call)
    else evidence sufficient or weak
      C->>L: buildGroundedPrompt → generateStructured (claims + quotes)
      C->>C: verifyQuoteInChunk per claim → dropUnverifiedClaims<br/>detectCanaryLeak → resolveAnswerState
      C-->>W: stream answer + citations + trace
      C->>DB: persist message (answer snapshot, cited_document_ids)
    end
  end
```

### 6.1 Answer contract (from `packages/shared`)

```ts
type AnswerState = "answered" | "partial" | "conflicting" | "not_found";

interface HighlightBox {
  pageNumber: number;
  x: number; y: number; width: number; height: number; // page-relative 0–1, origin top-left
}

interface VerifiedClaim {
  chunkId: string; documentId: string; documentTitle: string;
  versionNumber: number; pageNumber: number;
  text: string;             // the model's sentence (non-empty)
  quote: string;            // exact supporting text, verified server-side (non-empty)
  highlightBoxes: HighlightBox[];
}

interface RetrievalTrace {
  documentsSearched: number; passagesFound: number; passagesReranked: number;
  passagesKept: number; quotesVerified: number; quotesRejected: number;
}

// Discriminated on `state`; each state carries only the fields it needs.
type AnswerResult = { summary: string; trace: RetrievalTrace } & (
  | { state: "answered"; claims: VerifiedClaim[] }                          // ≥ 1 claim
  | { state: "partial"; claims: VerifiedClaim[]; missingAspects: string }   // ≥ 1 claim
  | { state: "conflicting"; claims: VerifiedClaim[] }                       // ≥ 2 claims
  | { state: "not_found"; claims: []; closestPassages: PassagePreview[] }
);
```

### 6.2 Why two independent gates
1. **Evidence gate (before the LLM):** if the reranker's top score is below `EVIDENCE_THRESHOLD`, which is tuned by the eval, nothing is generated, so nothing can be made up.
2. **Quote gate (after the LLM):** a claim survives only if its quote matches (normalised, fuzzy ≥ 0.9) text inside a chunk that retrieval actually returned for *this user*. Invented quotes and quotes from other chunks are dropped.

Either gate alone leaks errors. Together they make "wrong but confident" structurally hard.

### 6.3 Prompt-injection defences (documents are untrusted)

| Defence | Where |
|---|---|
| Hidden text removed before indexing; instruction-like text flagged | `trust-scan` stage |
| Spotlighting: document text wrapped in `<doc>` tags and datamarked; the system prompt declares it data | `buildGroundedPrompt` |
| Random canary token in the system prompt; output containing it is blocked | `detectCanaryLeak` |
| Strict JSON output validated by zod; free text outside the schema is discarded | `parseAnswerJson` |
| The model has no tools, no URLs, no other users' data: the worst case is a wrong answer about the user's own docs, which the quote gate catches | design |
| Output rendered as Markdown with raw HTML disabled | web `SafeMarkdown` |

---

## 7. Authentication and tenant isolation

### 7.1 Identity flow
1. The web app signs in with Supabase Auth (email + password, confirmation required, Turnstile on sign-up).
2. The session lives in cookies via `@supabase/ssr`; the access token (about 1 h) refreshes automatically.
3. `apiClient` sends `Authorization: Bearer <access token>`.
4. `requireAuth` verifies the signature against Supabase's JWKS, checks `aud` and `exp`, and sets `req.auth.userId = sub`.

### 7.2 Isolation layers

| # | Layer | Mechanism |
|---|---|---|
| 1 | API edge | `requireAuth` on every route except `/health` |
| 2 | DB connection | `createUserScopedDbClientFactory(connection)(accessToken)`: Postgres runs queries as the user, so `auth.uid()` is set |
| 3 | Row-Level Security | `using` + `with check (user_id = (select auth.uid()))` on every table; writes to chunks and versions revoked from `authenticated` |
| 4 | Search | `search_chunks_hybrid()` is `security invoker`, filters `user_id = auth.uid()` and `is_active` explicitly |
| 5 | Files | Private bucket, path `{userId}/…`, folder policy; 60-second signed URLs created with the user's client |
| 6 | Worker | Service client restricted by lint to worker and account modules; every query takes `userId` from the job row |
| 7 | API responses | 404 (not 403) for other users' resources; UUIDs only |
| 8 | Caching and logs | No cross-user caches; logs contain IDs only, never content or tokens |

### 7.3 Keys
- **Publishable (anon) key:** used by the web app and the user-scoped API client. Safe to expose because RLS protects every row.
- **Secret (service-role) key:** API environment on Render only. Never `NEXT_PUBLIC_*`, never in git (gitleaks in CI).

### 7.4 Isolation test matrix (CWYD-006, CI)

| B attempts | Expected |
|---|---|
| `GET /documents/{A.doc}` | 404 |
| `GET /documents/{A.doc}/file-url` | 404 |
| `DELETE /documents/{A.doc}` | 404; A's doc intact |
| `GET /chats/{A.chat}` | 404 |
| Ask a question answerable only from A's docs | `not_found` |
| PostgREST `select * from chunks` with B's token | 0 of A's rows |
| Upload with body `user_id = A` | Saved under B |
| Storage `download('{A.id}/…')` with B's token | Denied |

---

## 8. LLM provider layer

```ts
interface LlmProvider {
  readonly name: string;
  generateStructured<T>(req: StructuredRequest<T>, signal: AbortSignal): Promise<T>;
  streamText(req: TextRequest, signal: AbortSignal): AsyncIterable<string>;
}
```

`createFallbackLlmChain([geminiFlash, geminiFlashLite, openAiCompatibleFree])` tries each provider in order on `429`, `5xx` or timeout (20 s), and throws `LlmUnavailableError` → `AI_BUSY` when all fail. Providers without an API key are skipped. **No paid keys exist in any environment, so the app cannot generate a bill.** The quote gate runs no matter which model answered.

---

## 9. Frontend architecture

- **Server components** for pages and layout; **client components** only where there's interaction (dropzone, chat, viewer).
- **Data fetching:** TanStack Query through one typed `apiClient` (responses parsed with shared zod schemas). Document status uses `refetchInterval` while any document isn't ready, then stops.
- **Streaming:** `fetch` + `ReadableStream` SSE parser (`readAnswerStream`), cancelled with `AbortController` when the user leaves the chat.
- **UX principles:**
  - Every state is designed: loading, empty, partial, error, offline, cold start.
  - Every error tells the user what happened and what to do next. Error text comes from `ERROR_MESSAGES` in shared.
  - Destructive actions need a confirmation and give a receipt.
  - Keyboard and screen-reader accessible; works down to 375 px.

---

## 10. Error model

`AppError(code, httpStatus, userMessage, internalDetail?)`. Codes live in `packages/shared/src/errors.ts`, for example `UNAUTHENTICATED`, `DOCUMENT_NOT_FOUND`, `FILE_TOO_LARGE`, `UNSUPPORTED_FILE_TYPE`, `DUPLICATE_DOCUMENT`, `PDF_PASSWORD_PROTECTED`, `PDF_NO_TEXT_LAYER`, `QUOTA_EXCEEDED`, `NO_READY_DOCUMENTS`, `AI_BUSY`. The error middleware is the only place that turns errors into HTTP responses, and it never sends stack traces or internal details to clients.

---

## 11. Scalability path (no rewrite needed)

| Pressure | Today (free) | Next step | Code change |
|---|---|---|---|
| Ingestion volume | Worker in the API process | Run `worker.ts` as its own service; scale replicas (`SKIP LOCKED` already safe) | None |
| Queue features | Postgres table | pg-boss or a Redis/BullMQ adapter behind `claimNextIngestionJob` | One module |
| Vector size | Exact search per user (small collections) | HNSW index once a user has more than ~100k chunks; partition `chunks` by `user_id` hash; or a dedicated vector DB | One migration + retrieval repository |
| LLM quality / limits | Free chain | Add a paid provider to the chain | One provider file + env |
| Embedding quality | bge-small (384) | Larger model; re-embed in the background per version | Embed stage + migration |
| API traffic | 1 Render instance | Stateless API → horizontal replicas | None |

---

## 12. Key decisions (full log in `docs/decisions.md`)

| ID | Decision | Why | Trade-off |
|---|---|---|---|
| D1 | Monorepo, two deployables | One history, shared contracts, one-command run | Both apps share one CI |
| D2 | RLS + per-request user client | Isolation survives application bugs | Slightly more setup than a service key |
| D3 | Local embeddings + reranker | Free, no rate limits, text stays in-house | More RAM; English-centric |
| D4 | Quote-verified claims | Users can check every claim; invented sources are blocked | More "not found" answers (by design) |
| D5 | Postgres job queue | Free, transactional with data, no extra infrastructure | Lower throughput than Redis (fine for v1) |
| D6 | Store answer snapshot + cited document ids in messages | Old chats render instantly; deletion finds every citing message by document id | Redaction must run on delete (CWYD-020) |
| D7 | No OCR in v1 | Scope and time; detect and explain instead | Scanned PDFs are unsupported |
