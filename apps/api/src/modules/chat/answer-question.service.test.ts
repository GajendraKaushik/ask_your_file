import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { answerQuestion, type AnsweringDependencies } from "./answer-question.service.js";
import type { ChatStore, NewMessage } from "./chat-store.js";
import type { LlmChain } from "../llm/create-fallback-llm-chain.js";
import type { EvidenceResult, RetrievedPassage } from "../retrieval/retrieve-evidence.js";

const UUID = /^[0-9a-f-]{36}$/;
const CHAT_ID = "e1000000-0000-4000-8000-000000000001";
const CHUNK_A = "c1000000-0000-4000-8000-00000000000a";
const CHUNK_B = "c1000000-0000-4000-8000-00000000000b";
const DOC_A = "d1000000-0000-4000-8000-00000000000a";
const DOC_B = "d1000000-0000-4000-8000-00000000000b";
const VERSION_A = "f1000000-0000-4000-8000-00000000000a";
const VERSION_B = "f1000000-0000-4000-8000-00000000000b";
const CONTENT_A = "Refunds are issued within 14 days of purchase.";
const CONTENT_B = "Refunds are available for 30 days on digital goods.";

function passage(
  chunkId: string,
  documentId: string,
  versionId: string,
  content: string,
): RetrievedPassage {
  return {
    chunkId,
    documentId,
    versionId,
    kind: "text",
    content,
    headingPath: "",
    pageStart: 2,
    pageEnd: 2,
    spans: [],
    score: 4,
  };
}

function evidenceOf(
  passages: RetrievedPassage[],
  strength: EvidenceResult["strength"] = "sufficient",
): EvidenceResult {
  return { strength, passages, candidateCount: passages.length };
}

function fakeStore(previousQuestion?: string): ChatStore & { inserted: NewMessage[] } {
  const inserted: NewMessage[] = [];
  return {
    inserted,
    findChat: async () => ({ id: CHAT_ID, title: "New chat" }),
    findLatestUserQuestion: async () => previousQuestion,
    insertMessages: async (messages) => {
      inserted.push(...messages);
    },
    fetchVersionLabels: async () =>
      new Map([
        [VERSION_A, { documentTitle: "Policy", versionNumber: 1 }],
        [VERSION_B, { documentTitle: "Terms", versionNumber: 3 }],
      ]),
  };
}

function chainReplying(text: string | (() => never)): LlmChain {
  return {
    generateStructured: async (_request: unknown, parse: (value: string) => unknown) => {
      if (typeof text === "function") text();
      return parse(text as string);
    },
    streamText: async function* () {
      yield* [];
    },
  } as unknown as LlmChain;
}

function reply(claims: unknown[], extra: Record<string, unknown> = {}): string {
  return JSON.stringify({
    summary: "Summary.",
    conflicting: false,
    missingAspects: null,
    claims,
    ...extra,
  });
}

function dependencies(
  overrides: Partial<AnsweringDependencies> & { store?: ReturnType<typeof fakeStore> },
) {
  const store = overrides.store ?? fakeStore();
  const deps: AnsweringDependencies = {
    db: {} as SupabaseClient,
    store,
    chain: chainReplying(reply([])),
    retrieve: vi.fn(async () => evidenceOf([passage(CHUNK_A, DOC_A, VERSION_A, CONTENT_A)])),
    createCanary: () => "canary-test",
    logger: { warn: vi.fn() },
    ...overrides,
  };
  return { deps, store };
}

async function collect(
  deps: AnsweringDependencies,
  question: string,
  signal = new AbortController().signal,
) {
  const events = [];
  for await (const event of answerQuestion(
    deps,
    { chatId: CHAT_ID, question, documentIds: null },
    signal,
  )) {
    events.push(event);
  }
  return events;
}

const claimFor = (chunkId: string, quote: string) => ({ chunkId, quote, text: `Claim: ${quote}` });

describe("answerQuestion", () => {
  it("answers a greeting without retrieval", async () => {
    const { deps, store } = dependencies({});
    const events = await collect(deps, "hello");
    expect(events).toEqual([
      expect.objectContaining({ type: "reply", messageId: expect.stringMatching(UUID) }),
    ]);
    expect(deps.retrieve).not.toHaveBeenCalled();
    expect(store.inserted.map((message) => message.role)).toEqual(["user", "assistant"]);
  });

  it("answers from a verified quote and records the cited document", async () => {
    const { deps, store } = dependencies({
      chain: chainReplying(reply([claimFor(CHUNK_A, "within 14 days")])),
    });
    const events = await collect(deps, "What is the refund window?");
    const result = events.at(-1);
    expect(result).toMatchObject({ type: "result", answer: { state: "answered" } });
    expect(store.inserted.at(-1)?.citedDocumentIds).toEqual([DOC_A]);
  });

  it("drops an invented quote and keeps the verified claim", async () => {
    const { deps } = dependencies({
      chain: chainReplying(
        reply([claimFor(CHUNK_A, "within 14 days"), claimFor(CHUNK_A, "refunds take a year")]),
      ),
    });
    const result = (await collect(deps, "Refund window?")).at(-1);
    expect(result).toMatchObject({
      answer: { state: "answered", trace: { quotesVerified: 1, quotesRejected: 1 } },
    });
  });

  it("returns not_found when every claim is invented", async () => {
    const { deps } = dependencies({
      chain: chainReplying(
        reply([claimFor(CHUNK_A, "a quote that is nowhere in the chunk at all")]),
      ),
    });
    const result = (await collect(deps, "Refund window?")).at(-1);
    expect(result).toMatchObject({ answer: { state: "not_found", claims: [] } });
  });

  it("rejects a claim that cites a passage the model was not given", async () => {
    const { deps } = dependencies({
      chain: chainReplying(reply([claimFor(CHUNK_B, "within 14 days")])),
    });
    const result = (await collect(deps, "Refund window?")).at(-1);
    expect(result).toMatchObject({ answer: { state: "not_found" } });
  });

  it("shows conflicting sources from two documents", async () => {
    const { deps } = dependencies({
      retrieve: vi.fn(async () =>
        evidenceOf([
          passage(CHUNK_A, DOC_A, VERSION_A, CONTENT_A),
          passage(CHUNK_B, DOC_B, VERSION_B, CONTENT_B),
        ]),
      ),
      chain: chainReplying(
        reply([claimFor(CHUNK_A, "within 14 days"), claimFor(CHUNK_B, "available for 30 days")], {
          conflicting: true,
        }),
      ),
    });
    const result = (await collect(deps, "Refund window?")).at(-1);
    expect(result).toMatchObject({ answer: { state: "conflicting" } });
  });

  it("withholds the answer when the model repeats the canary, and logs only the chat id", async () => {
    const warn = vi.fn();
    const { deps } = dependencies({
      logger: { warn },
      chain: chainReplying(
        reply([claimFor(CHUNK_A, "within 14 days")], { summary: "canary-test" }),
      ),
    });
    const result = (await collect(deps, "Refund window?")).at(-1);
    expect(result).toMatchObject({ answer: { state: "not_found" } });
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ chatId: CHAT_ID, event: "canary_leak" }),
      expect.any(String),
    );
    expect(JSON.stringify(warn.mock.calls)).not.toContain("Refund window");
  });

  it("returns not_found without calling the model when retrieval finds nothing relevant", async () => {
    const chain = chainReplying(() => {
      throw new Error("the model must not be called");
    });
    const { deps } = dependencies({
      chain,
      retrieve: vi.fn(async () => evidenceOf([], "none")),
    });
    const result = (await collect(deps, "Refund window?")).at(-1);
    expect(result).toMatchObject({ answer: { state: "not_found", closestPassages: [] } });
    expect(JSON.stringify(result)).toContain("doesn't seem to be about your documents");
  });

  it("merges a short follow-up with the previous question before searching", async () => {
    const { deps } = dependencies({ store: fakeStore("What is the warranty period?") });
    await collect(deps, "and for refunds?");
    expect(deps.retrieve).toHaveBeenCalledWith(
      expect.anything(),
      "What is the warranty period? and for refunds?",
      {
        documentIds: null,
      },
    );
  });

  it("answers only the question asked, even when retrieval used a merged follow-up", async () => {
    const requests: unknown[] = [];
    const chain = {
      generateStructured: async (request: unknown, parse: (value: string) => unknown) => {
        requests.push(request);
        return parse(reply([claimFor(CHUNK_A, "within 14 days")]));
      },
      streamText: async function* () {
        yield* [];
      },
    } as unknown as LlmChain;
    const { deps } = dependencies({
      store: fakeStore("Which is faster, an HDD or an SSD?"),
      chain,
    });
    await collect(deps, "Who invented the computer?");
    expect(JSON.stringify(requests[0])).toContain("Who invented the computer?");
    expect(JSON.stringify(requests[0])).not.toContain("Which is faster");
  });

  it("builds the headline only from verified claim text, never from a free-text summary", async () => {
    const { deps } = dependencies({
      chain: chainReplying(
        reply([claimFor(CHUNK_A, "within 14 days")], {
          summary: "Refunds are available within 30 days and shipping is free.",
        }),
      ),
    });
    const result = (await collect(deps, "Refund window?")).at(-1);
    expect(result).toMatchObject({ answer: { summary: "Claim: within 14 days" } });
    expect(JSON.stringify(result)).not.toContain("shipping is free");
  });

  it("stores nothing and fails when the client has already disconnected", async () => {
    const controller = new AbortController();
    controller.abort();
    const abortingChain = {
      generateStructured: async () => {
        throw new DOMException("client left", "AbortError");
      },
      streamText: async function* () {
        yield* [];
      },
    } as unknown as LlmChain;
    const { deps, store } = dependencies({ chain: abortingChain });
    await expect(collect(deps, "Refund window?", controller.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(store.inserted).toHaveLength(0);
  });
});
