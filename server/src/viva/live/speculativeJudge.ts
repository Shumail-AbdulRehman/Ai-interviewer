const corrections = new Set([
  "nahi", "nahin", "nhi", "nah", "no", "not", "never", "actually", "matlab",
  "sorry", "rather", "نہیں", "نہی", "مت", "مطلب", "دراصل", "بلکہ",
]);

function words(text: string): string[] {
  return text.normalize("NFKC").toLowerCase().replaceAll("’", "'")
    .match(/[\p{L}\p{N}\p{M}]+(?:'[\p{L}\p{N}\p{M}]+)*/gu) ?? [];
}

/** Whether a reply to the partial text still fits the final text. */
export function canReuse(partial: string, final: string): boolean {
  const original = words(partial);
  const committed = words(final);
  const extra = committed.length - original.length;
  if (extra < 0 || extra >= 3) return false;

  let matched = 0;
  const added = committed.map(word => {
    if (word !== original[matched]) return true;
    matched++;
    return false;
  });
  if (matched !== original.length) return false;

  return !committed.some((word, index) =>
    (added[index] && (corrections.has(word) || word.endsWith("n't"))) ||
    (word === "i" && committed[index + 1] === "mean" && (added[index] || added[index + 1])),
  );
}
