/**
 * Yields the data of each server-sent event. An event ends at a blank line, and its data lines are
 * joined with newlines as the format requires. The reader is cancelled if the consumer stops early.
 */
export async function* readServerSentEvents(
  body: ReadableStream<Uint8Array> | null,
): AsyncGenerator<string> {
  if (!body) return;
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  const dataLines: string[] = [];
  let pending = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (pending + value).split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) {
        const event = consumeLine(line, dataLines);
        if (event !== undefined) yield event;
      }
    }
    if (pending) consumeLine(pending, dataLines);
    if (dataLines.length > 0) yield dataLines.join("\n");
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

function consumeLine(rawLine: string, dataLines: string[]): string | undefined {
  const line = rawLine.replace(/\r$/, "");
  if (line === "") {
    if (dataLines.length === 0) return undefined;
    const event = dataLines.join("\n");
    dataLines.length = 0;
    return event;
  }
  if (line.startsWith("data:")) dataLines.push(line.slice("data:".length).replace(/^ /, ""));
  return undefined;
}
