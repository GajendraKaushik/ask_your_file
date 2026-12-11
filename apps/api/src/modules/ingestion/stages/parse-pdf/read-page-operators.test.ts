import { OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { readPageOperators } from "./read-page-operators.js";

const PAGE = { width: 612, height: 792 };

function list(steps: [number, unknown[]][]) {
  return { fnArray: steps.map(([fn]) => fn), argsArray: steps.map(([, args]) => args) };
}

function showText(text: string): [number, unknown[]] {
  return [OPS.showText, [[...text].map((unicode) => ({ unicode }))]];
}

describe("readPageOperators", () => {
  it("records each shown text with the fill colour in effect", () => {
    const { shownTexts } = readPageOperators(
      list([
        [OPS.setFillRGBColor, ["#ffffff"]],
        showText("hidden"),
        [OPS.setFillRGBColor, ["#000000"]],
        showText("visible"),
      ]),
      PAGE,
    );
    expect(shownTexts.map((shown) => [shown.text, shown.style.fillColor])).toEqual([
      ["hidden", { red: 255, green: 255, blue: 255 }],
      ["visible", { red: 0, green: 0, blue: 0 }],
    ]);
  });

  it("restores the fill colour saved before a save operation", () => {
    const { shownTexts } = readPageOperators(
      list([
        [OPS.setFillRGBColor, ["#ffffff"]],
        [OPS.save, []],
        [OPS.setFillRGBColor, ["#000000"]],
        [OPS.restore, []],
        showText("after"),
      ]),
      PAGE,
    );
    expect(shownTexts[0]?.style.fillColor).toEqual({ red: 255, green: 255, blue: 255 });
  });

  it("marks text drawn with render mode 3 as invisible", () => {
    const { shownTexts } = readPageOperators(
      list([[OPS.setTextRenderingMode, [3]], showText("ghost")]),
      PAGE,
    );
    expect(shownTexts[0]?.style.isInvisible).toBe(true);
  });

  it("detects a dark page from a full-page dark rectangle", () => {
    const { hasDarkBackground } = readPageOperators(
      list([
        [OPS.setFillRGBColor, ["#101010"]],
        [OPS.constructPath, [[OPS.rectangle], [0, 0, PAGE.width, PAGE.height]]],
        [OPS.fill, []],
      ]),
      PAGE,
    );
    expect(hasDarkBackground).toBe(true);
  });

  it("does not treat a small dark rectangle as the page background", () => {
    const { hasDarkBackground } = readPageOperators(
      list([
        [OPS.setFillRGBColor, ["#101010"]],
        [OPS.constructPath, [[OPS.rectangle], [0, 0, 50, 50]]],
        [OPS.fill, []],
      ]),
      PAGE,
    );
    expect(hasDarkBackground).toBe(false);
  });

  it("does not treat a light full-page rectangle as a dark background", () => {
    const { hasDarkBackground } = readPageOperators(
      list([
        [OPS.setFillRGBColor, ["#ffffff"]],
        [OPS.constructPath, [[OPS.rectangle], [0, 0, PAGE.width, PAGE.height]]],
        [OPS.fill, []],
      ]),
      PAGE,
    );
    expect(hasDarkBackground).toBe(false);
  });

  it("normalises glyph text so it can be matched against extracted text", () => {
    const { shownTexts } = readPageOperators(list([showText("ﬁnance")]), PAGE);
    expect(shownTexts[0]?.text).toBe("finance");
  });
});
