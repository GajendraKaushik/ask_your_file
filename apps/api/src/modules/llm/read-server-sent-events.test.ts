import { describe, expect, it } from "vitest";
import { readServerSentEvents } from "./read-server-sent-events.js";

function bodyOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

async function collect(chunks: string[]): Promise<string[]> {
  const events: string[] = [];
  for await (const event of readServerSentEvents(bodyOf(chunks))) events.push(event);
  return events;
}

describe("readServerSentEvents", () => {
  it("joins an event that arrives split across chunks", async () => {
    await expect(collect(['data: {"a":', "1}\n\ndata: second\n\n"])).resolves.toEqual([
      '{"a":1}',
      "second",
    ]);
  });

  it("accepts CRLF line endings", async () => {
    await expect(collect(["data: one\r\n\r\ndata: two\r\n\r\n"])).resolves.toEqual(["one", "two"]);
  });

  it("joins several data lines in one event with newlines, as the format requires", async () => {
    await expect(collect(['data: {"a":\ndata: 1}\n\n'])).resolves.toEqual(['{"a":\n1}']);
  });

  it("returns nothing for a missing body", async () => {
    const events: string[] = [];
    for await (const event of readServerSentEvents(null)) events.push(event);
    expect(events).toEqual([]);
  });
});
