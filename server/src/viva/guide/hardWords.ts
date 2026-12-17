/** Formal words the question writer tends to use, each with an easy one. */
const easyWords: Readonly<Record<string, string>> = {
  utilise: "use", utilize: "use", influence: "change", facilitate: "help", implement: "build", demonstrate: "show", illustrate: "show",
  determine: "find out", obtain: "get", require: "need", ensure: "make sure", occur: "happen", prevent: "stop", mitigate: "reduce",
  rationale: "reason", implication: "result", consequence: "result", significance: "why it matters", distinguish: "tell apart",
  differentiate: "tell apart", subsequently: "then", prior: "before", sufficient: "enough", numerous: "many", approximately: "about",
  commence: "start", terminate: "end", modify: "change", alter: "change", retain: "keep", acquire: "get", adversely: "badly",
  leverage: "use", enhance: "make better", optimal: "best", contribute: "help", constitute: "make up", encounter: "meet",
  scenario: "case", whereas: "but", thereby: "so", hence: "so", regarding: "about", via: "through", possess: "have",
};

const hard = new RegExp(`\\b(${Object.keys(easyWords).join("|")})(?:s|d|es|ed|ing)?\\b`, "giu");

/** Formal words in an English question, except words the topic itself is about. */
export function hardWords(text: string, topicName = ""): string[] {
  const topic = topicName.toLowerCase();
  return [...new Set([...text.matchAll(hard)].map(([, word]) => word.toLowerCase()))].filter(word => !topic.includes(word));
}

export const easierWords = (words: readonly string[]) => words.map(word => `"${easyWords[word]}" instead of "${word}"`).join(", ");
