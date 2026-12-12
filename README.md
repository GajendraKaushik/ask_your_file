# Ask Your Files

Sign up, upload your own documents (PDF, DOCX, TXT or Markdown), and ask questions about them. Every answer quotes a passage from your documents and links to where it came from. If the documents don't contain the answer, the app says so instead of guessing.

The app runs on free tiers only. The LLM is Google Gemini's free tier, and embeddings and reranking run locally.

## Stack

- `apps/web`: Next.js (App Router) and Tailwind CSS
- `apps/api`: Express and TypeScript
- `packages/shared`: zod schemas and shared types
- Supabase: Auth, Postgres with pgvector and row-level security, and a private Storage bucket
- Models: `bge-small-en-v1.5` for embeddings and `ms-marco-MiniLM-L-6-v2` for reranking, both run locally via `@huggingface/transformers`

## Run it locally

### Prerequisites

- Node.js 22 or newer
- Docker Desktop, running (Supabase runs in Docker on your machine)
- A free Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)

### 1. Install

```bash
git clone https://github.com/GajendraKaushik/ask_your_file.git
cd ask_your_file
npm install
```

### 2. Start the local Supabase stack

```bash
npx supabase start
```

The first run downloads several Docker images and can take a few minutes. It also applies the migrations in `supabase/migrations/`. When it finishes, it prints the API URL and keys. You can print them again at any time with:

```bash
npx supabase status
```

### 3. Create `.env`

```bash
cp .env.example .env
```

Fill in these values in `.env`:

| Variable                                                              | Value                              |
| --------------------------------------------------------------------- | ---------------------------------- |
| `SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_URL`                         | the API URL from `supabase status` |
| `SUPABASE_PUBLISHABLE_KEY` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the anon key                       |
| `SUPABASE_SECRET_KEY`                                                 | the service_role key               |
| `GEMINI_API_KEY`                                                      | your Gemini key                    |

Leave the rest as they are. The `.env` file is git-ignored, so keep your keys out of commits. Do not paste keys into issues or chats.

The app skips any provider with an empty key. Without `GEMINI_API_KEY`, questions return "LLM not configured" and uploads still work.

The app tries Gemini first. If Gemini is unavailable, it falls back to the OpenAI-compatible provider in `.env` (NVIDIA by default, using `thinkingmachines/inkling-2-mini`). Set `OPENAI_COMPATIBLE_API_KEY` to enable it. Question text and the document passages used for an answer are sent to whichever provider answers. Use only dummy or public documents with these free providers.

### 4. Start the app

```bash
npm run dev
```

This starts the API on <http://localhost:4000> and the web app on <http://localhost:3000>. Check the API with <http://localhost:4000/health>.

Stop both with `Ctrl+C`. Stop Supabase with `npx supabase stop`.

## Test the UI

Open <http://localhost:3000>. Local sign-up does not send email, so you can use any email address and password.

1. **Sign up.** Go to <http://localhost:3000/signup>. After you sign up, you go straight to the chat page. The header shows your daily usage, for example "Questions today 0 of 50 · Uploads 0 of 10".
2. **Upload a document.** Open **Documents** and drop a PDF, DOCX, TXT or Markdown file on the upload area. Wait until the status reads **Ready**. Select the document to see its safety scan and actions.
3. **Ask a question.** Go to **Chat**, ask a question about the document, and check that:
   - the answer shows a citation chip;
   - clicking the chip opens the source with the passage highlighted;
   - the header counter goes up by one.
4. **Check the refusal.** Ask something the document does not cover, such as "What is the weather in London?". The app should say the documents don't contain the answer.
5. **Rename and delete.** In the chat list, use the pencil icon to rename a chat and the trash icon to delete it.
6. **Delete a document.** Delete it on the Documents page. It should disappear from the list.
7. **Check the layout.** Resize the browser to about 375 px wide. The page should stay usable.

Each user can ask 50 questions and upload 10 documents per UTC day. The counter resets at midnight UTC.

### Tips for testing

- Use a small document, about a few pages, so uploads finish quickly.
- If the chat says the AI service is busy, wait a minute and try again. Gemini's free tier limits requests per minute.
- To start with an empty database, run `npx supabase db reset`. This deletes all local accounts and documents.

## Tests

```bash
npm run verify
```

`verify` runs the typecheck, lint, formatting check, duplicate-code check, dead-code check and unit tests. Run it before every commit.

The database and isolation tests need the local Supabase stack from step 2:

```bash
npx supabase test db
```

```bash
npm run test:isolation
```

Set `TEST_SUPABASE_URL`, `TEST_SUPABASE_PUBLISHABLE_KEY` and `TEST_SUPABASE_SECRET_KEY` in `.env` to the same local values as the Supabase variables. The isolation suite checks that one user cannot read another user's documents or chats.

## Evaluate retrieval

```bash
npm run eval
```

This runs the retrieval and answer checks and writes `eval/report.md`. It calls Gemini, so it uses your free daily quota. Run it only when you change retrieval, prompts or thresholds.

## Demo video

Link: https://drive.google.com/file/d/16OLMOAB6Ese2_PtxL8jVEmuH4NBCfcyC/view?usp=sharing

Suggested flow, about three minutes:

1. Sign up, then upload `computer_and_its_parts_plain_text.pdf` and wait for **Ready**.
2. Ask "Which is faster, an HDD or an SSD, and why?" and point at the two quote chips.
3. Ask "Who invented the computer?" and show that the app says the documents do not mention it, with no guessed answer.
4. Show the header counter, then open the quote to show the highlighted passage.

## The decision I would defend hardest

**An answer is shown only when every claim matches a verified quote.**

Each claim must name a passage that was given to the model, and its quote must be found in that passage. Numbers in the quote must match exactly, so "within 30 days" cannot pass against "within 14 days". Claims that fail are dropped. If no claims survive, the answer is "not found". The model is never trusted to decide what the user sees.

Why: a fabricated citation cannot reach the user, and a similarity score alone would let wrong numbers through. The trade-off is that some correct answers are dropped when the quote does not match closely enough. The known gaps are listed in [`docs/decisions.md`](docs/decisions.md) under D-017.

## AI mistakes caught in production

These are the three production problems that users hit. In each case the AI had assumed something that was true locally and false on the hosted service.

1. **Hosted database missing permissions (CWYD-031, CWYD-034, CWYD-035).** Uploads, quote reads and the ingestion worker failed with "permission denied". The AI assumed the hosted project had the same default permissions as the local Supabase stack. It did not. Caught from the Render logs. Fixed with migrations that grant the permissions explicitly, then checked on the hosted project with `has_table_privilege` and `has_function_privilege`.
2. **Deploy builds failing on Render and Vercel (CWYD-030, CWYD-032, CWYD-033).** The API build used a `tsup` flag that this version does not support. The web build failed because the hosting service skips dev dependencies, so the Tailwind, PostCSS and TypeScript build tools were missing. Caught from the build logs. Fixed with a `tsup.config.ts`, moving the build tools to runtime dependencies, and a `prepare` script that does not fail.
3. **A follow-up answered the wrong question (CWYD-038).** A short question was joined to the previous one so the search had the subject. The joined text also went into the prompt, so "Who invented the computer?" was answered with the SSD text. Caught by a live test. Fixed so the prompt uses only the question asked, with a test that checks it.

## Code review

The review rules are in [`docs/review-rules.md`](docs/review-rules.md). They require an independent reviewer, a second agent that confirms or rejects each finding, and a fix commit for every confirmed finding. Full independent reviews were not run on every recent branch. The recent fixes were checked with `npm run verify` (459 tests) and against the live services, as described above.

## Project docs

- `docs/PLAN.md`: tasks, acceptance criteria and edge cases
- `docs/ARCHITECTURE.md`: structure, layering and data model
- `docs/decisions.md`: trade-offs and decisions
- `docs/review-rules.md`: how every branch is reviewed before merge
