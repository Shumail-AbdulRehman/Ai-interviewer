export type Point = { x: number; y: number };

/** Bar heights in percent of the plot. The tallest keeps room above it for its label. */
export function barHeights(counts: readonly number[], tallestPercent = 84) {
  const tallest = Math.max(0, ...counts);
  return counts.map(count => tallest ? count / tallest * tallestPercent : 0);
}

/** Only the tallest bar is labelled. The latest one wins a tie. */
export function labelledBar(counts: readonly number[]) {
  const tallest = Math.max(0, ...counts);
  return tallest ? counts.lastIndexOf(tallest) : -1;
}

export function share(part: number, whole: number) {
  return whole > 0 ? Math.round(part / whole * 100) : 0;
}

export type LineBox = { width: number; height: number; left: number; right: number; top: number; bottom: number };

/** Positions on a 0 to 10 plot. One point sits in the middle. */
export function markPoints(marks: readonly number[], box: LineBox): Point[] {
  const span = box.width - box.left - box.right;
  return marks.map((mark, index) => ({
    x: box.left + span * (marks.length > 1 ? index / (marks.length - 1) : 0.5),
    y: markY(mark, box),
  }));
}

export function markY(mark: number, { height, top, bottom }: LineBox) {
  return top + (height - top - bottom) * (1 - mark / 10);
}

/** Every label that fits, always keeping the last one. */
export function shownLabels(count: number, width: number, labelWidth = 84) {
  const step = Math.max(1, Math.ceil(count / Math.max(1, Math.floor(width / labelWidth))));
  return Array.from({ length: count }, (_, index) => (count - 1 - index) % step === 0);
}

/** A small line that starts at a mark of 2. Lower marks rest on the bottom edge. */
export function trendPoints(marks: readonly number[], width: number, height: number): Point[] {
  return marks.map((mark, index) => ({
    x: 6 + (width - 12) * (marks.length > 1 ? index / (marks.length - 1) : 1),
    y: trendY(mark, height),
  }));
}

export function trendY(mark: number, height: number) {
  return 6 + (height - 12) * (1 - (Math.max(2, mark) - 2) / 8);
}

/** Cuts at a word, and never leaves a joining word hanging: "Arrays and complexity" becomes "Arrays". */
export function shortLabel(text: string, longest = 13) {
  const characters = Array.from(text);
  if (characters.length <= longest) return text;
  const words = characters.slice(0, longest + 1).join("").split(" ").slice(0, -1).join(" ").replace(/(?:\s+(?:and|or|of|the|to|in|for|with|vs|an?|&))+$/i, "");
  return Array.from(words).length >= 5 ? words : `${characters.slice(0, longest - 1).join("").trimEnd()}…`;
}
