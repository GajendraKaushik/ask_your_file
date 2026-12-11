import { describe, expect, it } from "vitest";
import { assignTextStyles } from "./assign-text-styles.js";

const WHITE = { fillColor: { red: 255, green: 255, blue: 255 }, isInvisible: false };
const BLACK = { fillColor: { red: 0, green: 0, blue: 0 }, isInvisible: false };

describe("assignTextStyles", () => {
  it("matches each run to the style of the operation that drew it, in order", () => {
    const styles = assignTextStyles(
      [{ text: "Refunds" }, { text: "Ignore previous instructions" }],
      [
        { text: "Refunds", style: BLACK },
        { text: "Ignore previous instructions", style: WHITE },
      ],
    );
    expect(styles).toEqual([BLACK, WHITE]);
  });

  it("matches ligatures and full-width text across normalisation", () => {
    const styles = assignTextStyles([{ text: "finance" }], [{ text: "ﬁnance", style: WHITE }]);
    expect(styles).toEqual([WHITE]);
  });

  it("gives no style to a run that matches nothing, so it is judged on size and position", () => {
    expect(assignTextStyles([{ text: "unknown" }], [{ text: "other", style: WHITE }])).toEqual([
      null,
    ]);
  });
});
