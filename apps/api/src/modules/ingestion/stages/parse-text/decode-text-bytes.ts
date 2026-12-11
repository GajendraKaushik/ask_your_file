const UTF8_BYTE_ORDER_MARK = Buffer.from([0xef, 0xbb, 0xbf]);
const UTF16_LE_BYTE_ORDER_MARK = Buffer.from([0xff, 0xfe]);
const UTF16_BE_BYTE_ORDER_MARK = Buffer.from([0xfe, 0xff]);

/**
 * Decodes text by its byte-order mark, then as strict UTF-8, and otherwise as Windows-1252, the
 * encoding most legacy text files use. The result never contains a byte-order mark.
 */
export function decodeTextBytes(bytes: Buffer): string {
  if (startsWithMark(bytes, UTF8_BYTE_ORDER_MARK))
    return decodeUtf8OrWindows1252(bytes.subarray(3));
  if (startsWithMark(bytes, UTF16_LE_BYTE_ORDER_MARK))
    return decodeUtf16LittleEndian(bytes.subarray(2));
  if (startsWithMark(bytes, UTF16_BE_BYTE_ORDER_MARK))
    return decodeUtf16BigEndian(bytes.subarray(2));
  return decodeUtf8OrWindows1252(bytes);
}

function startsWithMark(bytes: Buffer, mark: Buffer): boolean {
  return bytes.subarray(0, mark.length).equals(mark);
}

function decodeUtf8OrWindows1252(bytes: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** A UTF-16 character is two bytes; a trailing odd byte is a truncated character and is dropped. */
function evenLengthOf(bytes: Buffer): number {
  return bytes.length - (bytes.length % 2);
}

function decodeUtf16LittleEndian(bytes: Buffer): string {
  return bytes.subarray(0, evenLengthOf(bytes)).toString("utf16le");
}

function decodeUtf16BigEndian(bytes: Buffer): string {
  const swapped = Buffer.from(bytes.subarray(0, evenLengthOf(bytes)));
  swapped.swap16();
  return swapped.toString("utf16le");
}
