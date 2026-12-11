import { describe, expect, it } from "vitest";
import type { AnswerStreamEvent } from "@cwyd/shared";
import { readAnswerStream } from "./read-answer-stream";

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

async function collect(chunks: string[]): Promise<AnswerStreamEvent[]> {
  const events: AnswerStreamEvent[] = [];
  await readAnswerStream(streamOf(chunks), (event) => events.push(event));
  return events;
}

describe("readAnswerStream", () => {
  it("reports events in order", async () => {
    const events = await collect([
      'data: {"type":"stage","stage":"searching"}\n\n',
      'data: {"type":"reply","messageId":"11111111-1111-4111-8111-111111111111","text":"Hello"}\n\n',
    ]);
    expect(events.map((event) => event.type)).toEqual(["stage", "reply"]);
  });

  it("joins an event that arrives split across chunks", async () => {
    const events = await collect(['data: {"type":"stage",', '"stage":"reading"}\n', "\n"]);
    expect(events).toEqual([{ type: "stage", stage: "reading" }]);
  });

  it("reads a final event that has no trailing blank line", async () => {
    const events = await collect(['data: {"type":"stage","stage":"verifying"}']);
    expect(events).toEqual([{ type: "stage", stage: "verifying" }]);
  });

  it("ignores blank keep-alive blocks", async () => {
    const events = await collect([
      "\n\n",
      ": ping\n\n",
      'data: {"type":"stage","stage":"searching"}\n\n',
    ]);
    expect(events).toHaveLength(1);
  });

  it("throws on an event the schema does not accept, instead of skipping it", async () => {
    await expect(collect(['data: {"type":"mystery"}\n\n'])).rejects.toThrow(/cannot read/);
  });
});
