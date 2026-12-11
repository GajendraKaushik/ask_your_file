import { IngestionError } from "../../ingestion-error.js";

const END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06054b50;
const CENTRAL_DIRECTORY_ENTRY_SIGNATURE = 0x02014b50;
const END_OF_CENTRAL_DIRECTORY_MIN_BYTES = 22;
/** The search reaches back at most this far, which is the largest possible zip comment. */
const MAX_ZIP_COMMENT_BYTES = 0xffff;
const ENTRY_COUNT_OFFSET = 10;
const CENTRAL_DIRECTORY_OFFSET_OFFSET = 16;
const ENTRY_FIXED_BYTES = 46;
const ENTRY_UNCOMPRESSED_SIZE_OFFSET = 24;
const ENTRY_NAME_LENGTH_OFFSET = 28;
const ENTRY_EXTRA_LENGTH_OFFSET = 30;
const ENTRY_COMMENT_LENGTH_OFFSET = 32;
const ZIP64_SENTINEL = 0xffffffff;

/** A Word document's text is far smaller than this even when it is long. */
const MAX_DOCX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
/** Ordinary Word files compress a few times; a ratio this high is a deliberate bomb. */
const MAX_DOCX_EXPANSION_RATIO = 100;

function findEndOfCentralDirectory(zip: Buffer): number {
  const lowest = Math.max(
    0,
    zip.length - END_OF_CENTRAL_DIRECTORY_MIN_BYTES - MAX_ZIP_COMMENT_BYTES,
  );
  for (
    let offset = zip.length - END_OF_CENTRAL_DIRECTORY_MIN_BYTES;
    offset >= lowest;
    offset -= 1
  ) {
    if (zip.readUInt32LE(offset) === END_OF_CENTRAL_DIRECTORY_SIGNATURE) return offset;
  }
  return -1;
}

/** Adds up the sizes every zip entry declares it expands to, from the central directory. */
function sumDeclaredUncompressedBytes(zip: Buffer): number {
  const endRecord = findEndOfCentralDirectory(zip);
  if (endRecord === -1)
    throw new IngestionError("DOCX_UNREADABLE", true, { internalDetail: "no zip directory" });
  const entryCount = zip.readUInt16LE(endRecord + ENTRY_COUNT_OFFSET);
  let offset = zip.readUInt32LE(endRecord + CENTRAL_DIRECTORY_OFFSET_OFFSET);
  if (offset === ZIP64_SENTINEL)
    throw new IngestionError("DOCX_UNREADABLE", true, { internalDetail: "zip64" });
  let total = 0;
  for (let entry = 0; entry < entryCount; entry += 1) {
    if (offset + ENTRY_FIXED_BYTES > zip.length)
      throw new IngestionError("DOCX_UNREADABLE", true, { internalDetail: "truncated directory" });
    if (zip.readUInt32LE(offset) !== CENTRAL_DIRECTORY_ENTRY_SIGNATURE)
      throw new IngestionError("DOCX_UNREADABLE", true, { internalDetail: "bad directory entry" });
    const declared = zip.readUInt32LE(offset + ENTRY_UNCOMPRESSED_SIZE_OFFSET);
    if (declared === ZIP64_SENTINEL)
      throw new IngestionError("DOCX_UNREADABLE", true, { internalDetail: "zip64 entry" });
    total += declared;
    offset +=
      ENTRY_FIXED_BYTES +
      zip.readUInt16LE(offset + ENTRY_NAME_LENGTH_OFFSET) +
      zip.readUInt16LE(offset + ENTRY_EXTRA_LENGTH_OFFSET) +
      zip.readUInt16LE(offset + ENTRY_COMMENT_LENGTH_OFFSET);
  }
  return total;
}

/**
 * Refuses a Word file whose entries would expand to too much text, before any library unpacks
 * it. The upload limit counts compressed bytes, and deflate can expand text by roughly a
 * thousandfold, so the declared sizes are checked here.
 */
export function assertDocxExpansionIsSafe(docxBytes: Buffer): void {
  const declared = sumDeclaredUncompressedBytes(docxBytes);
  const isTooLarge =
    declared > MAX_DOCX_UNCOMPRESSED_BYTES ||
    declared > docxBytes.length * MAX_DOCX_EXPANSION_RATIO;
  if (isTooLarge) {
    throw new IngestionError("DOCX_TOO_LARGE", true, {
      internalDetail: `declares ${declared} bytes from ${docxBytes.length}`,
    });
  }
}
