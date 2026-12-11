import { describe, expect, it } from "vitest";
import { computeMinHashSignature } from "../../core/similarity/minhash.js";
import {
  findLikelyPreviousVersion,
  normaliseTitleForComparison,
  type VersionCandidate,
} from "./find-likely-previous-version.js";

const POLICY_V1 =
  "Refunds are paid within thirty days of the return request. Shipping fees are not refunded. " +
  "Refunds go back to the original payment method and never take longer than two weeks.";
const POLICY_V2 = POLICY_V1.replace("thirty days", "forty five days");
const BOILERPLATE =
  "This agreement is governed by the laws of England. Each party keeps its own costs. " +
  "Notices must be given in writing and delivered by hand or by post to the registered address.";

function candidate(
  documentId: string,
  title: string,
  text: string,
  createdAt: string,
): VersionCandidate {
  return { documentId, title, createdAt, signature: computeMinHashSignature(text) };
}

const OLD_POLICY = candidate("old", "Refund Policy v1.pdf", POLICY_V1, "2026-01-01T00:00:00Z");
const NEW_POLICY = candidate("new", "Refund Policy v2.pdf", POLICY_V2, "2026-02-01T00:00:00Z");

describe("findLikelyPreviousVersion", () => {
  it("does not offer two different documents from one template when only the party names differ", () => {
    const acme = candidate("acme", "Contract Acme.pdf", BOILERPLATE, "2026-01-01T00:00:00Z");
    const globex = candidate("globex", "Contract Globex.pdf", BOILERPLATE, "2026-02-01T00:00:00Z");
    expect(findLikelyPreviousVersion(globex, [acme], new Set())).toBeNull();
  });

  it("offers an older document with the same title and nearly the same text", () => {
    expect(findLikelyPreviousVersion(NEW_POLICY, [OLD_POLICY], new Set())?.documentId).toBe("old");
  });

  it("does not offer a document with similar boilerplate but a different title", () => {
    const otherContract = candidate(
      "contract",
      "Supplier Contract.pdf",
      BOILERPLATE,
      "2026-01-01T00:00:00Z",
    );
    const newContract = candidate(
      "new",
      "Office Lease.pdf",
      BOILERPLATE + " Rent is due monthly.",
      "2026-02-01T00:00:00Z",
    );
    expect(findLikelyPreviousVersion(newContract, [otherContract], new Set())).toBeNull();
  });

  it("never offers a newer document, or the newest one itself", () => {
    const later = candidate("later", "Refund Policy v3.pdf", POLICY_V2, "2026-03-01T00:00:00Z");
    expect(findLikelyPreviousVersion(NEW_POLICY, [later, NEW_POLICY], new Set())).toBeNull();
  });

  it("skips documents the user already decided about", () => {
    expect(findLikelyPreviousVersion(NEW_POLICY, [OLD_POLICY], new Set(["old"]))).toBeNull();
  });

  it("returns nothing when the candidate has no signature yet", () => {
    const unindexed = { ...OLD_POLICY, signature: [] };
    expect(findLikelyPreviousVersion(NEW_POLICY, [unindexed], new Set())).toBeNull();
  });
});

describe("normaliseTitleForComparison", () => {
  it("drops the extension and punctuation, and keeps the version number", () => {
    expect(normaliseTitleForComparison("Refund-Policy_v2.PDF")).toBe("refund policy v2");
  });
});
