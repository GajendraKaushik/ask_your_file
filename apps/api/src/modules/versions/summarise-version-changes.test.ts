import { describe, expect, it } from "vitest";
import type { VersionSection } from "./build-version-sections.js";
import { summariseVersionChanges } from "./summarise-version-changes.js";

function section(headingPath: string, text: string, embedding: number[]): VersionSection {
  return { headingPath, occurrence: 0, text, embedding };
}

describe("summariseVersionChanges", () => {
  it("reports sections that were added, removed or whose text changed", () => {
    const previous = [
      section("Refunds", "Paid in 30 days.", [1, 0]),
      section("Fees", "None.", [0, 1]),
    ];
    const current = [
      section("Refunds", "Paid in 45 days.", [1, 0]),
      section("Delivery", "Two days.", [1, 1]),
    ];
    expect(summariseVersionChanges(previous, current)).toEqual({
      addedSections: ["Delivery"],
      removedSections: ["Fees"],
      changedSections: ["Refunds"],
    });
  });

  it("reports nothing when the text is the same apart from whitespace", () => {
    const previous = [section("Refunds", "Paid in 30 days.", [1, 0])];
    const current = [section("Refunds", "Paid   in 30 days.", [1, 0])];
    expect(summariseVersionChanges(previous, current)).toEqual({
      addedSections: [],
      removedSections: [],
      changedSections: [],
    });
  });

  it("counts a renamed section as changed, not as one removed and one added", () => {
    const previous = [section("Refunds", "Paid in 30 days.", [1, 0, 0])];
    const current = [section("Money back", "Paid in 30 days.", [0.99, 0.05, 0])];
    expect(summariseVersionChanges(previous, current)).toEqual({
      addedSections: [],
      removedSections: [],
      changedSections: ["Money back"],
    });
  });

  it("does not pair sections that are unrelated, even under a new heading", () => {
    const previous = [section("Refunds", "Paid in 30 days.", [1, 0])];
    const current = [section("Warranty", "Two years.", [0, 1])];
    expect(summariseVersionChanges(previous, current)).toEqual({
      addedSections: ["Warranty"],
      removedSections: ["Refunds"],
      changedSections: [],
    });
  });
  it("reports a removed repeated heading as removed, not as a change to the first copy", () => {
    const first = { ...section("Fees", "Late fee.", [1, 0]), occurrence: 0 };
    const second = { ...section("Fees", "Setup fee.", [0, 1]), occurrence: 1 };
    const summary = summariseVersionChanges([first, second], [first]);
    expect(summary.removedSections).toEqual(["Fees"]);
    expect(summary.changedSections).toEqual([]);
  });
});
