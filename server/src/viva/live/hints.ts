const commonWords = new Set([
  "about", "above", "after", "again", "also", "another", "because", "been", "before", "being", "both", "between", "cannot", "could", "does",
  "doing", "each", "either", "every", "from", "have", "having", "here", "into", "itself", "just", "like", "made", "make", "makes", "many", "more", "most",
  "much", "must", "need", "needs", "never", "only", "other", "otherwise", "over", "provided", "rather", "same", "should", "some", "such", "than", "that",
  "their", "them", "then", "there", "these", "they", "thing", "this", "those", "through", "used", "uses", "using", "very", "want", "well", "were", "what",
  "when", "where", "which", "while", "will", "with", "within", "without", "would", "your", "merely", "still", "thus", "able", "allow", "allows",
]);

/** A rough word stem, enough to match "probes", "probing" and "probed". */
function stems(text: string): Set<string> {
  const found = new Set<string>();
  for (const [word] of text.normalize("NFKC").toLowerCase().matchAll(/[\p{L}\p{N}]{4,}/gu)) {
    if (commonWords.has(word)) continue;
    const stem = word.replace(/(?:ies|ied)$/u, "y").replace(/(?:ing|ed|es|s|e|ly)$/u, "");
    found.add(stem.length >= 3 ? stem : word);
  }
  return found;
}

/**
 * Whether a question gives away an understanding point: it repeats a good part of the point's own wording that
 * neither the topic, an earlier question nor the student has used. One shared word is only the subject of the question.
 */
export function revealsPoint(question: string, pointText: string, knownTexts: readonly string[]): boolean {
  const known = stems(knownTexts.join(" "));
  const unknown = [...stems(pointText)].filter(stem => !known.has(stem));
  const asked = stems(question);
  const shared = unknown.filter(stem => asked.has(stem)).length;
  return shared >= 2 && (shared >= 4 || shared / unknown.length >= 0.5);
}
