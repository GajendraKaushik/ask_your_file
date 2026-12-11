import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { IngestionError } from "../../ingestion-error.js";
import { parseDocx } from "./parse-docx.js";

const fixturePath = (name: string) =>
  fileURLToPath(new URL(`./__fixtures__/${name}`, import.meta.url));

async function failureOf(promise: Promise<unknown>): Promise<IngestionError> {
  const error: unknown = await promise.then(
    () => undefined,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(IngestionError);
  return error as IngestionError;
}

describe("parseDocx", () => {
  it("reads a heading, a paragraph and a table in document order", async () => {
    const parsed = await parseDocx(readFileSync(fixturePath("refund-policy.docx")));
    expect(parsed.blocks.map((block) => [block.kind, block.text])).toEqual([
      ["heading", "Refund Policy"],
      ["paragraph", "Refunds are issued within 14 days of purchase."],
      ["table", "Plan | Price\nBasic | 10 USD"],
    ]);
    expect(parsed.blocks[0]?.headingLevel).toBe(1);
    expect(parsed.blocks[2]?.tableRows).toEqual([
      ["Plan", "Price"],
      ["Basic", "10 USD"],
    ]);
  });

  it("returns no blocks for a Word file with an empty body", async () => {
    const parsed = await parseDocx(readFileSync(fixturePath("empty-body.docx")));
    expect(parsed.blocks).toEqual([]);
  });

  it("refuses a file that expands to far more text than its size, before unpacking it", async () => {
    const error = await failureOf(parseDocx(readFileSync(fixturePath("expansion-bomb.docx"))));
    expect(error.code).toBe("DOCX_TOO_LARGE");
    expect(error.isPermanent).toBe(true);
  });

  it("rejects bytes that are not a Word document with a permanent, named reason", async () => {
    const error = await failureOf(parseDocx(Buffer.from("not a zip file")));
    expect(error.code).toBe("DOCX_UNREADABLE");
    expect(error.isPermanent).toBe(true);
  });
});
