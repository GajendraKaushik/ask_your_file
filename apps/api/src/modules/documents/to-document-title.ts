const MAX_TITLE_CHARACTERS = 255;
const UNTITLED = "Untitled document";
const CONTROL_CHARACTERS = /\p{Cc}/gu;

/** A display title from an uploaded file's name: no folders, no control characters, bounded. */
export function toDocumentTitle(fileName: string): string {
  const baseName = fileName.split(/[\\/]/).pop() ?? "";
  const cleaned = baseName
    .normalize("NFC")
    .replace(CONTROL_CHARACTERS, "")
    .replace(/\s+/g, " ")
    .trim();
  const bounded = Array.from(cleaned).slice(0, MAX_TITLE_CHARACTERS).join("");
  return bounded || UNTITLED;
}
