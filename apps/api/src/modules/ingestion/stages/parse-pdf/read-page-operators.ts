import { OPS } from "pdfjs-dist/legacy/build/pdf.mjs";

/** Fill colour as 0–255 channels, or null when the content stream sets a colour we don't read. */
export interface FillColor {
  red: number;
  green: number;
  blue: number;
}

/** How a run of text is drawn: its fill colour and whether the text render mode makes it invisible. */
export interface TextStyle {
  fillColor: FillColor | null;
  isInvisible: boolean;
}

/** One text-showing operation: the text it draws and the style it was drawn with. */
export interface ShownText {
  text: string;
  style: TextStyle;
}

export interface PageOperators {
  shownTexts: ShownText[];
  /** True when a dark rectangle covers the page, so light text on it is visible to the reader. */
  hasDarkBackground: boolean;
}

interface PageSize {
  width: number;
  height: number;
}

interface GraphicsState {
  fillColor: FillColor | null;
  renderMode: number;
}

interface OperatorList {
  fnArray: number[];
  argsArray: unknown[][];
}

const DEFAULT_STATE: GraphicsState = {
  fillColor: { red: 0, green: 0, blue: 0 },
  renderMode: 0,
};
const CHANNEL_MAX = 255;
const INVISIBLE_RENDER_MODE = 3;
/** A rectangle this large, filled with a dark colour, is a dark page background. */
const DARK_BACKGROUND_COVERAGE = 0.9;
const DARK_CHANNEL_LIMIT = 128;
const RECTANGLE_VALUE_COUNT = 4;

/** Letters and digits only, lower-cased and NFKC-normalised: the two views differ in both. */
export function comparableText(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function parseHexColor(hex: string): FillColor | null {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match?.[1]) return null;
  const value = Number.parseInt(match[1], 16);
  return { red: (value >> 16) & 0xff, green: (value >> 8) & 0xff, blue: value & 0xff };
}

function grayColor(level: unknown): FillColor | null {
  if (typeof level !== "number") return null;
  const channel = Math.round(Math.min(1, Math.max(0, level)) * CHANNEL_MAX);
  return { red: channel, green: channel, blue: channel };
}

function isDark(color: FillColor | null): boolean {
  return color !== null && Math.max(color.red, color.green, color.blue) < DARK_CHANNEL_LIMIT;
}

/** Glyph objects carry the character; the numbers between them are spacing adjustments. */
function textOfShowArgument(argument: unknown): string {
  if (!Array.isArray(argument)) return "";
  return argument
    .filter(
      (glyph): glyph is { unicode: string } =>
        typeof glyph === "object" && glyph !== null && "unicode" in glyph,
    )
    .map((glyph) => glyph.unicode)
    .join("");
}

/** Operands each path operator consumes; the path's operands are one flat list. */
const PATH_OPERAND_COUNTS = new Map<number, number>([
  [OPS.moveTo, 2],
  [OPS.lineTo, 2],
  [OPS.curveTo, 6],
  [OPS.curveTo2, 4],
  [OPS.curveTo3, 4],
  [OPS.closePath, 0],
  [OPS.rectangle, RECTANGLE_VALUE_COUNT],
]);

/** Rectangles in a path, as [width, height] in page units. Other path shapes are skipped. */
function rectangleSizesOf(pathOperators: unknown, pathArgs: unknown): [number, number][] {
  if (!Array.isArray(pathOperators) || !Array.isArray(pathArgs)) return [];
  const sizes: [number, number][] = [];
  let argIndex = 0;
  for (const operator of pathOperators) {
    const count = PATH_OPERAND_COUNTS.get(Number(operator));
    if (count === undefined) break;
    if (operator === OPS.rectangle) {
      sizes.push([
        Math.abs(Number(pathArgs[argIndex + 2])),
        Math.abs(Number(pathArgs[argIndex + 3])),
      ]);
    }
    argIndex += count;
  }
  return sizes;
}

function coversMostOfPage(sizes: [number, number][], page: PageSize): boolean {
  const pageArea = page.width * page.height;
  return sizes.some(
    ([width, height]) => pageArea > 0 && (width * height) / pageArea >= DARK_BACKGROUND_COVERAGE,
  );
}

/**
 * Walks a page's operator list and records, for every text-showing operation, its text and the
 * style it was drawn with. Graphics state saves and restores are honoured. A colour set in a form
 * we don't decode yields no colour, so that text is judged on size and position only.
 */
export function readPageOperators(operators: OperatorList, page: PageSize): PageOperators {
  const shownTexts: ShownText[] = [];
  const stateStack: GraphicsState[] = [];
  let state: GraphicsState = { ...DEFAULT_STATE };
  let pendingRectangles: [number, number][] = [];
  let hasDarkBackground = false;
  operators.fnArray.forEach((operator, index) => {
    const args = operators.argsArray[index] ?? [];
    if (operator === OPS.constructPath) {
      pendingRectangles = rectangleSizesOf(args[0], args[1]);
      return;
    }
    if (operator === OPS.fill || operator === OPS.eoFill) {
      hasDarkBackground ||= isDark(state.fillColor) && coversMostOfPage(pendingRectangles, page);
    }
    pendingRectangles = [];
    state = applyOperator(operator, args, state, stateStack, shownTexts);
  });
  return { shownTexts, hasDarkBackground };
}

function applyOperator(
  operator: number,
  args: unknown[],
  state: GraphicsState,
  stateStack: GraphicsState[],
  shownTexts: ShownText[],
): GraphicsState {
  if (operator === OPS.save) {
    stateStack.push(state);
    return state;
  }
  if (operator === OPS.restore) return stateStack.pop() ?? { ...DEFAULT_STATE };
  if (operator === OPS.setFillRGBColor)
    return withFill(state, typeof args[0] === "string" ? parseHexColor(args[0]) : null);
  if (operator === OPS.setFillGray) return withFill(state, grayColor(args[0]));
  if (
    operator === OPS.setFillCMYKColor ||
    operator === OPS.setFillColor ||
    operator === OPS.setFillColorN
  ) {
    return withFill(state, null);
  }
  if (operator === OPS.setTextRenderingMode) return { ...state, renderMode: Number(args[0]) };
  if (operator === OPS.showText || operator === OPS.showSpacedText) {
    const style = {
      fillColor: state.fillColor,
      isInvisible: state.renderMode === INVISIBLE_RENDER_MODE,
    };
    shownTexts.push({ text: textOfShowArgument(args[0]).normalize("NFKC"), style });
  }
  return state;
}

function withFill(state: GraphicsState, fillColor: FillColor | null): GraphicsState {
  return { ...state, fillColor };
}
