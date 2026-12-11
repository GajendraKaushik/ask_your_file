import { answerStreamEventSchema, type AnswerStreamEvent } from "@cwyd/shared";

const DATA_PREFIX = "data: ";
const EVENT_SEPARATOR = "\n\n";

/**
 * Reports each server-sent event in order. An event that does not match the shared schema means the
 * stream is broken, so this throws rather than skipping it and showing a silently incomplete answer.
 */
export async function readAnswerStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: AnswerStreamEvent) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffered = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffered += decoder.decode(value, { stream: true });
    const blocks = buffered.split(EVENT_SEPARATOR);
    buffered = blocks.pop() ?? "";
    for (const block of blocks) emitBlock(block, onEvent);
  }
  buffered += decoder.decode();
  emitBlock(buffered, onEvent);
}

function emitBlock(block: string, onEvent: (event: AnswerStreamEvent) => void): void {
  const payload = block
    .split("\n")
    .filter((line) => line.startsWith(DATA_PREFIX))
    .map((line) => line.slice(DATA_PREFIX.length))
    .join("\n");
  if (payload === "") return;
  const parsed = answerStreamEventSchema.safeParse(parseJson(payload));
  if (!parsed.success) throw new Error("The answer stream sent an event the app cannot read.");
  onEvent(parsed.data);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
