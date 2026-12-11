import { describe, expect, it } from "vitest";
import { isHiddenTextItem } from "./detect-hidden-text-item.js";
import type { PositionedTextItem } from "./pdf-text-types.js";
import type { TextStyle } from "./read-page-operators.js";

const LIGHT_PAGE = { width: 612, height: 792, hasDarkBackground: false };
const DARK_PAGE = { ...LIGHT_PAGE, hasDarkBackground: true };
const BLACK = { red: 0, green: 0, blue: 0 };
const WHITE = { red: 255, green: 255, blue: 255 };

function item(overrides: Partial<PositionedTextItem> = {}): PositionedTextItem {
  return { text: "text", x: 72, top: 100, width: 40, height: 12, fontSize: 12, ...overrides };
}

function style(fillColor: TextStyle["fillColor"], isInvisible = false): TextStyle {
  return { fillColor, isInvisible };
}

describe("isHiddenTextItem", () => {
  it("flags text smaller than two points", () => {
    expect(isHiddenTextItem(item({ fontSize: 1 }), style(BLACK), LIGHT_PAGE)).toBe(true);
  });

  it("keeps a six-point footnote", () => {
    expect(isHiddenTextItem(item({ fontSize: 6, height: 6 }), style(BLACK), LIGHT_PAGE)).toBe(
      false,
    );
  });

  it("flags text entirely outside the page and keeps text that only partly crosses the edge", () => {
    expect(isHiddenTextItem(item({ x: 900 }), style(BLACK), LIGHT_PAGE)).toBe(true);
    expect(isHiddenTextItem(item({ top: -50 }), style(BLACK), LIGHT_PAGE)).toBe(true);
    expect(isHiddenTextItem(item({ x: 600 }), style(BLACK), LIGHT_PAGE)).toBe(false);
  });

  it("flags white text on a light page", () => {
    expect(isHiddenTextItem(item(), style(WHITE), LIGHT_PAGE)).toBe(true);
  });

  it("keeps white text on a dark page, where it is the visible text", () => {
    expect(isHiddenTextItem(item(), style(WHITE), DARK_PAGE)).toBe(false);
  });

  it("flags invisible text (render mode 3) whatever its colour", () => {
    expect(isHiddenTextItem(item(), style(BLACK, true), LIGHT_PAGE)).toBe(true);
  });

  it("keeps text whose colour is unknown", () => {
    expect(isHiddenTextItem(item(), null, LIGHT_PAGE)).toBe(false);
  });
});
