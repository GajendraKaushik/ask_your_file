import type { VerifiedClaim } from "@cwyd/shared";
import type { CitablePassage } from "./build-grounded-prompt.js";
import type { ModelClaim } from "./parse-model-answer.js";
import { mapQuoteToHighlightBoxes } from "./map-quote-to-highlight-boxes.js";
import { verifyQuoteInChunk } from "./verify-quote-in-chunk.js";

interface ClaimVerification {
  verified: VerifiedClaim[];
  rejectedCount: number;
}

/**
 * Keeps a claim only when it cites a passage that was actually given to the model and its quote is
 * really in that passage. Everything else is dropped, so an invented quote never reaches the user.
 */
export function verifyModelClaims(
  claims: ModelClaim[],
  passages: CitablePassage[],
): ClaimVerification {
  const byChunkId = new Map(passages.map((passage) => [passage.chunkId, passage]));
  const verified: VerifiedClaim[] = [];
  let rejectedCount = 0;
  for (const claim of claims) {
    const passage = byChunkId.get(claim.chunkId);
    if (passage && verifyQuoteInChunk(claim.quote, passage.content)) {
      verified.push(toVerifiedClaim(claim, passage));
    } else {
      rejectedCount += 1;
    }
  }
  return { verified, rejectedCount };
}

function toVerifiedClaim(claim: ModelClaim, passage: CitablePassage): VerifiedClaim {
  const highlightBoxes = mapQuoteToHighlightBoxes(claim.quote, passage.content, passage.spans);
  return {
    text: claim.text,
    quote: claim.quote,
    chunkId: passage.chunkId,
    documentId: passage.documentId,
    documentTitle: passage.documentTitle,
    versionNumber: passage.versionNumber,
    pageNumber: highlightBoxes[0]?.pageNumber ?? passage.pageNumber,
    highlightBoxes,
  };
}
