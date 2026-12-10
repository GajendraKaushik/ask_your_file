import { MAX_UPLOAD_BYTES, type SupportedMimeType } from "@cwyd/shared";
import { fileTypeFromBuffer } from "file-type";
import { AppError } from "../../core/errors/app-error.js";

export interface ValidatedUpload {
  mimeType: SupportedMimeType;
  fileExtension: string;
}

const PDF: ValidatedUpload = { mimeType: "application/pdf", fileExtension: "pdf" };
const DOCX: ValidatedUpload = {
  mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  fileExtension: "docx",
};
const PLAIN_TEXT: ValidatedUpload = { mimeType: "text/plain", fileExtension: "txt" };
const MARKDOWN: ValidatedUpload = { mimeType: "text/markdown", fileExtension: "md" };

const SUPPORTED_TYPE_BY_DETECTED_MIME = new Map<string, ValidatedUpload>([
  [PDF.mimeType, PDF],
  [DOCX.mimeType, DOCX],
]);
const TEXT_TYPE_BY_EXTENSION = new Map<string, ValidatedUpload>([
  ["txt", PLAIN_TEXT],
  ["text", PLAIN_TEXT],
  ["md", MARKDOWN],
  ["markdown", MARKDOWN],
]);

const TEXT_SAMPLE_BYTES = 8192;
const MAX_CONTROL_BYTE_RATIO = 0.01;

function readLowercaseExtension(fileName: string): string {
  const lastDot = fileName.lastIndexOf(".");
  return lastDot === -1 ? "" : fileName.slice(lastDot + 1).toLowerCase();
}

const UTF16_BYTE_ORDER_MARKS = [Buffer.from([0xff, 0xfe]), Buffer.from([0xfe, 0xff])];

/**
 * Text has no NUL bytes and almost no other control bytes; the encoding is decided later.
 * UTF-16 text (full of NUL bytes) is recognised by its byte-order mark.
 */
function looksLikeText(buffer: Buffer): boolean {
  if (UTF16_BYTE_ORDER_MARKS.some((mark) => buffer.subarray(0, 2).equals(mark))) return true;
  const sample = buffer.subarray(0, TEXT_SAMPLE_BYTES);
  let controlBytes = 0;
  for (const byte of sample) {
    if (byte === 0) return false;
    const isWhitespaceControl = byte === 0x09 || byte === 0x0a || byte === 0x0d || byte === 0x0c;
    if (byte < 0x20 && !isWhitespaceControl) controlBytes += 1;
  }
  return controlBytes / sample.length <= MAX_CONTROL_BYTE_RATIO;
}

/**
 * Decides what a file really is from its bytes, not its name: a renamed .exe is rejected even
 * when called "report.pdf". Text formats have no signature, so they are accepted by extension
 * only when the bytes actually look like text.
 */
export async function validateUploadedFile(buffer: Buffer, fileName: string): Promise<ValidatedUpload> {
  if (buffer.length === 0) throw new AppError("EMPTY_FILE");
  if (buffer.length > MAX_UPLOAD_BYTES) throw new AppError("FILE_TOO_LARGE");

  // Text is checked first: short signatures such as "BM" (bitmap) can start ordinary text, while
  // executables and archives always contain NUL bytes and so never pass as text.
  const textType = TEXT_TYPE_BY_EXTENSION.get(readLowercaseExtension(fileName));
  if (textType && looksLikeText(buffer)) return textType;

  const detected = await fileTypeFromBuffer(buffer);
  const supported = detected ? SUPPORTED_TYPE_BY_DETECTED_MIME.get(detected.mime) : undefined;
  if (supported) return supported;
  throw new AppError("UNSUPPORTED_FILE_TYPE", {
    internalDetail: detected ? `detected ${detected.mime}` : "no signature and not text",
  });
}
