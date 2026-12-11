export interface LineRange {
  start: number;
  end: number;
}

/** Character offsets of each line in a text whose lines are separated by one newline. */
export function computeLineRanges(text: string): LineRange[] {
  let start = 0;
  return text.split("\n").map((line) => {
    const range = { start, end: start + line.length };
    start = range.end + 1;
    return range;
  });
}
