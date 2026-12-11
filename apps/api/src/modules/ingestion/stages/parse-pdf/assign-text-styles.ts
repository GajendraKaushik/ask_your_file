import { comparableText, type ShownText, type TextStyle } from "./read-page-operators.js";

/**
 * Gives each text run the style of the operation that drew it, by matching text in order. A run
 * that can't be matched gets no style, so it is judged on size and position only.
 */
export function assignTextStyles(
  texts: { text: string }[],
  shownTexts: ShownText[],
): (TextStyle | null)[] {
  const shownComparable = shownTexts.map((shown) => comparableText(shown.text));
  let cursor = 0;
  return texts.map(({ text }) => {
    const wanted = comparableText(text);
    if (wanted.length === 0) return null;
    const found = shownComparable.findIndex(
      (candidate, index) => index >= cursor && candidate.includes(wanted),
    );
    if (found === -1) return null;
    cursor = found + 1;
    return shownTexts[found]?.style ?? null;
  });
}
