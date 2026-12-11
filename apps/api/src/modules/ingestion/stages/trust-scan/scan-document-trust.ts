import type { TrustReport } from "@cwyd/shared";
import type { ParsedDocument } from "../../parsed-document.js";
import { isInstructionLikeText } from "./detect-instruction-like-text.js";
import { stripInvisibleCharacters, stripInvisibleText } from "./strip-invisible-characters.js";

interface TrustScanResult {
  document: ParsedDocument;
  report: TrustReport;
}

function uniqueSorted(pageNumbers: number[]): number[] {
  return [...new Set(pageNumbers)].sort((a, b) => a - b);
}

/**
 * Cleans invisible characters out of every block and reports what the document tried to hide or
 * smuggle in. Hidden PDF text is never indexed, but it is still checked for instruction-like
 * phrases, since a hidden instruction is the attack this scan exists for.
 */
export function scanDocumentTrust(parsed: ParsedDocument): TrustScanResult {
  const cleanedBlocks = parsed.blocks.map(stripInvisibleCharacters);
  const cleanedHidden = parsed.hiddenTextRuns.map((run) => ({
    pageNumber: run.pageNumber,
    ...stripInvisibleText(run.text),
  }));
  const flaggedPages = [
    ...cleanedBlocks
      .map((result) => result.block)
      .filter((block) => isInstructionLikeText(block.text))
      .map((block) => block.pageStart),
    ...cleanedHidden.filter((run) => isInstructionLikeText(run.text)).map((run) => run.pageNumber),
  ];
  const invisibleCharacterCount =
    cleanedBlocks.reduce((total, result) => total + result.removedCount, 0) +
    cleanedHidden.reduce((total, run) => total + run.removedCount, 0);
  const report: TrustReport = {
    hiddenTextCount: parsed.hiddenTextRuns.length,
    hiddenTextPages: uniqueSorted(parsed.hiddenTextRuns.map((run) => run.pageNumber)),
    instructionLikeCount: flaggedPages.length,
    instructionLikePages: uniqueSorted(flaggedPages),
    invisibleCharacterCount,
    scannedPages: parsed.scannedPageNumbers,
    summary: null,
    suggestedQuestions: [],
  };
  return { document: { ...parsed, blocks: cleanedBlocks.map((result) => result.block) }, report };
}
