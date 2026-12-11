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

---

## D-010 · The heading path is embedded as a prefix and indexed (CWYD-013)

**Decision:** each passage is embedded from its heading path followed by its text ("Refunds > Exceptions" on the first line), and the heading path is also indexed for keyword search through the chunk's `fts` column.

**Why:** a passage that only says "within 14 days" can't be matched to a question about refunds on its own words; the heading supplies the topic. Both the vector and keyword searches use the same text, so they agree.

**Trade-off:** a passage that repeats a heading embeds a little more noise into the vector. The eval harness (CWYD-022) should compare this against plain-text embedding before the threshold is fixed.

## D-011 · Every write to a version is fenced by the job attempt that holds it (CWYD-013)

**Decision:** chunk saves, the discard of a version's chunks and activation are database functions that take the job's attempt number. Each acts only while that attempt holds a job that is still processing, and the version is still processing. A worker that has lost its job gets `CLAIM_LOST` and changes nothing.

Activation supersedes the previous version and deletes its chunks in one transaction. The discard deletes every chunk of the version when the claim is held, or when the version was cancelled. It never runs for a version that is already active.

**Why:** a worker can stall past the stale-lock window while another attempt takes the job over. Without a fence, the old worker could delete the new attempt's chunks, or activate a version it no longer owns. A retry also has to clear partial chunks left by a crashed attempt, which only the claim holder may do.

**Trade-off:** the fencing rules live in SQL and are tested with pgTAP. A worker that loses its job after its last check, but before its write, is still stopped by the database, not by the worker.

## D-012 · Failures discard the attempt's chunks, and a missing embedding model is a transient error (CWYD-013)

**Decision:** when a stage fails, the worker calls the fenced discard before rethrowing. The embedding model loads on the first batch. A failed load is forgotten, and the job fails with `EMBEDDING_MODEL_UNAVAILABLE` as a transient error, so the worker retries it with backoff. Once the attempts are used up, the version fails with the same code and a message that tells the user to upload the file again.

**Why:** partial chunks from a failed attempt would otherwise stay in the table, and a retry would add duplicates. Loading the model at boot would slow every API start, and a download failure should not stop the API.

**Trade-off:** the first job after a cold start can wait for the model download. A download that runs longer than the stale-lock window (600 s) can let another attempt take the job over; the fence then stops the slower worker from writing anything.

## D-013 · DOCX and text parsers share the PDF output shape; Word files are size-checked before unpacking (CWYD-010)

**Decision:** DOCX goes through mammoth to HTML, then parse5 to blocks. Plain text and Markdown are split at blank lines, and a Markdown heading on a paragraph's first line becomes a heading. All three return the same `ParsedDocument` as the PDF parser, with every block on page 1. Before any unpacking, the Word file's zip directory is read and refused when its entries declare more than 50 MB of text, or more than 100 times its own compressed size. Images are never encoded.

Parser choice is a switch in `parseDocumentFile`, not the `selectParserForMimeType` function named in PLAN §6. The text parser takes a `"text" | "markdown"` format argument instead of a separate function, so the two text formats share one code path.

**Why:** the upload limit counts compressed bytes, and deflate can expand text roughly a thousandfold, so a 20 MB upload could otherwise use gigabytes of memory in the shared worker. Mammoth's default would also encode every image as a data URI that the parser then discards.

**Trade-off:** the size check reads the zip directory and trusts its declared sizes. A file that lies about them is still bounded by mammoth's own reading of the entries, but this is not a hard memory limit. Zip64 archives are refused as unreadable.

## D-014 · Trust scan removes hidden text before indexing and reports, never obeys, instruction-like text (CWYD-011)

**Decision:** a PDF run is hidden when it is under 2 points, lies entirely off the page, is drawn with the invisible text render mode, or is drawn in a near-white fill on a page whose background is light. A page is dark when a full-page dark rectangle is filled; there the colour rule does not apply, because light text is the visible text. Fill colour and render mode come from the page's operator list and are matched to each text run by its text, after Unicode NFKC normalisation on both sides. Hidden runs are never chunked or indexed, but their text is still checked for instruction-like phrases, so a hidden instruction is reported. Invisible characters (zero-width space, word joiner, byte-order mark, Unicode tag block) are removed from every format's text and table cells, with source spans moved to match. Zero-width joiner and non-joiner are kept, because Persian, Devanagari and emoji sequences need them. Instruction-like phrases are flagged, not removed: the answer pipeline treats all document text as data. The report uses the existing `trustReportSchema` from CWYD-002 and is stored through a fenced database function before activation.

**Why:** hidden text is a common way to smuggle instructions into a document that a human reviewer never sees. Removing it before indexing keeps it out of answers and quotes; reporting it lets the user see the risk. The dark-page rule keeps dark-theme PDFs readable.

**Trade-off:** the dark-page check looks only for a full-page dark rectangle. A white-on-dark banner on a light page is hidden by the colour rule, so that text is lost from the index (and reported). A run whose text is split across drawing operations may match no style and escape the colour check; it is still judged on size and position. Text hidden under a drawn shape other than a full-page background is not detected. The off-page rule rarely fires, since pdf.js already omits text drawn fully outside the page. Instruction matching is English-only and is a warning, not a guarantee; its phrase list is short and deliberately conservative, so it misses paraphrases.

## D-015 · Retrieval fuses vector and keyword search, reranks with a local cross-encoder, and grades evidence before any answer (CWYD-014)

**Decision:** a question first needs a ready document, or it fails with `NO_READY_DOCUMENTS` without searching. A question with no real word (only stopwords or symbols) is not searched. Otherwise the question is embedded behind bge's retrieval instruction, and the hybrid search returns the top 20 by vector and the top 20 by full text, scoped to the user's active versions. The two lists are fused with reciprocal rank fusion (constant 60). Table rows are replaced by their table, the top 20 are reranked by the local `ms-marco-MiniLM-L-6-v2` cross-encoder, and the top 6 are returned with their scores. The best score grades the evidence: at least 0 is sufficient, at least -4 is weak, below that is none. These thresholds are provisional and come from the evaluation sweep (CWYD-022).

The embedding and reranking models load on first use through `core/models`, with the loader injected so tests use fakes. A failed load is reported as `ModelUnavailableError` and retried on the next call. Ingestion maps it to a transient failure; retrieval maps it to the `EMBEDDING_MODEL_UNAVAILABLE` app error (503). Database failures in retrieval are `DatabaseError` and reach the client as a generic 500 until a route needs a finer code. The retriever has no route yet; it is wired in CWYD-016.

**Why:** the vector search finds paraphrases, the keyword search finds exact identifiers such as "clause 14.2(b)", and fusing them keeps both. The cross-encoder is much more accurate than the vector score alone, and it runs locally at no cost. Grading the evidence before generation is the first of the two gates that stop unsupported answers.

**Measured:** on one check with the real models, a relevant passage scored +3.9 and an unrelated one -11.2, so the thresholds sit in a clear gap for that pair. This is one pair, not a measurement; the eval report is the evidence.

**Trade-off:** the model ids and thresholds are fixed in code, not environment configuration, so changing them needs a commit. The models are downloaded from Hugging Face on first use, so a cold start can be slow on a free server; the worker and the API each keep their own copy in memory. Thresholds in `retrieval-settings.ts` are the place to tune; the PLAN's "config" is met by that one file.

## D-016 · LLM calls share one timeout and fall back only before output (CWYD-015)

**Decision:** every provider call has one timeout (`LLM_REQUEST_TIMEOUT_MS`, default 20 s) covering the whole call, including a stream from start to finish. Providers are tried in a fixed order: Gemini Flash, Gemini Flash-Lite, then the OpenAI-compatible free endpoint. A provider without a key is skipped. Rate limits, timeouts, server errors, rejected keys and unusable JSON fall through to the next provider. Streams fall back only before the first chunk. When everything fails, the client gets `AI_BUSY` with the shortest retry-after hint. Malformed JSON gets one repair retry from the same provider before it is skipped.

**Why:** a fixed order with a single timeout is simple to reason about on free tiers. Falling back after the first streamed chunk would show the user two different answers, so the stream either completes on one provider or fails.

**Trade-off:** a healthy answer that takes longer than 20 s is cut off, and nothing is retried after the first chunk. Free-tier answers are short, so the limit is generous. If the evaluation shows long answers being cut off, the timeout becomes an idle timeout between chunks instead; that change is a config and small code change, not a design change.

## D-017 · Answers are assembled only from verified quotes, with deterministic steps around the model (CWYD-016)

**Decision:** a question is first classified as greeting, help or document question by pattern. Greetings and help are answered from fixed text with no retrieval and no model call. A document question is searched (CWYD-014), then sent to the model with the passages wrapped in `<doc>` delimiters and a canary token in the rules. Every claim must name a passage that was given to the model and carry a quote that is found in that passage: exact after normalisation, or at least 0.9 similar, with every number in the quote present exactly. Claims that fail are dropped. The answer state comes from the surviving claims: none is `not_found`; two documents with the model's conflict flag is `conflicting`; a stated missing aspect is `partial`; otherwise `answered`. A reply that repeats the canary is withheld, and only the chat id is logged. Retrieval with no relevant passage returns `not_found` without calling the model.

**Why:** the model is never trusted to decide what the user sees. A quote that is not in the document cannot pass, so a fabricated citation cannot reach the user. Requiring the numbers to match exactly stops "within 30 days" from passing against "within 14 days", which a similarity score alone would allow.

**Known gaps (recorded, not hidden):**
- Off-topic questions are not separately detected. They reach retrieval, find nothing relevant, and return `not_found`, which the UI can explain as "outside your documents".
- A follow-up is rewritten by joining it to the previous question, not by a model. A model rewrite is a later improvement.
- The `AI_BUSY` retry-after hint is logged and held in the error, but the stream's error event carries only the code. The HTTP response for a busy error before streaming can carry it; the stream cannot without changing the shared error schema.
- The answer pipeline has no route-level quota yet; CWYD-023 adds it.

**Amendments after review (CWYD-016 fixes):**
- The model's free-text summary is no longer shown. The headline is built from the verified claims' text, so it can say no more than the verified quotes. The model's summary field was removed from the prompt.
- Quote verification works on whole words: an exact match must start and end at word boundaries, so "30" does not match "130" or "30th". A figure in the quote must appear in the matched passage itself, and negations ("not", "never", "cannot" and similar) must match on both sides.
- A question whose retrieval finds nothing relevant gets an off-topic scope message, not "not found". "Not found" is kept for questions about the documents that the model could not answer from verified quotes.
- Help requests must match the whole message. A question that starts with a help phrase is a document question.
- The canary is checked on the raw reply and on the parsed fields. More than six claims are cut to six instead of failing the reply.
- The user and assistant rows are written in one insert, and the request is checked for disconnection before anything is stored.
- Corrected: the `AI_BUSY` retry hint cannot reach an HTTP response, because the stream has already sent its 200 headers. It is not in the stream's error event either; see the known gaps above.
