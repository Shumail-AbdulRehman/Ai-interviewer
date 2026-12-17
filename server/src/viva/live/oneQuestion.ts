import { normalizeSpeech } from "./wording.js";

/** What the examiner is asked to keep to. The checks allow a little more, because a good question is worth a few extra words. */
export const QUESTION_WORDS = 16;
export const LEAD_WORDS = 8;
export const MAX_QUESTION_WORDS = QUESTION_WORDS + 4;
export const MAX_LEAD_WORDS = LEAD_WORDS + 4;
const SMALL_PAIR_WORDS = 14;

export const wordCount = (text: string) => text.match(/\S*[\p{L}\p{N}]\S*/gu)?.length ?? 0;

const verb = "(?:is|are|was|were|do|does|did|can|could|would|will|should|has|have|had|happens?|changes?|goes|makes?|causes?|keeps?|comes?|gets?|gives?|takes?|stops?|stays?|starts?|ends?|breaks?|moves?|means?|needs?|becomes?|helps?)";
/** A second question after a joining word. "and what you get" or "and when it fails" only continues the first one. */
const joined = new RegExp(
  `(?:[,;]\\s*|\\s+)(?:and|or|but)\\s+(?:then\\s+|so\\s+|also\\s+)?(?=(?:what|which|who|where|when|why|how)\\b(?!\\s+(?:it|they|we|you|he|she|the|a|an|this|that|your|its)\\b)(?:\\s+[\\p{L}\\p{N}'-]+){0,2}?\\s+${verb}\\b`
  + "|(?:do|does|did|is|are|can|will|would)\\s+(?:it|they|this|that|the)\\b)|\\s*;\\s*(?=(?:what|which|who|where|when|why|how)\\b)", "u");
/** A clause that asks something by itself. "You said it stops" and "Sometimes it changes" do not. */
const asking = /^\W*(?:(?:so|then|okay|ok|hmm|now|and)\b,?\s+)?(?:(?:if|suppose|when|in|for|with|after|before)\s[^,;]+,\s*)?(?:(?:in|at|on|under|for|from|to|by|with)\s+)?(?:what|which|who|whose|where|when|why|how|do|does|did|is|are|was|were|can|could|would|will|should|has|have)\b/u;
const openWord = /\b(?:what|which|who|where|when|why|how)\b/u;
const urduWord = /(?:^|[^\p{L}\p{N}])(?:kya|kia|kyun|kyu|kaise|kaisay|kab|kahan|kitn[aeiy]|kaun|kaunsa|kaunsi|kis|کیا|کیوں|کیسے|کب|کہاں|کتن[اےی]|کون|کس)(?![\p{L}\p{N}])/u;
const urduJoin = /(?:[,،]\s*|\s+)(?:aur|lekin|اور|لیکن)\s+/gu;
const needsThought = /\bwhy\b|\bhow\b(?! (?:many|much|long|often|big)\b)|(?:^|[^\p{L}])(?:kyun|kyu|kaise|kaisay|کیوں|کیسے)(?!\p{L})/u;

/** Where a second question starts, or undefined for a single question. Two small facts may share one question. */
function secondStart(text: string): number | undefined {
  const first = text.search(/[?؟]/u);
  if (first >= 0 && /[\p{L}\p{N}]/u.test(text.slice(first + 1))) return first;
  const line = text.toLowerCase();
  let at: number | undefined;
  const match = joined.exec(line);
  const before = match ? line.slice(0, match.index) : "";
  // "Does it stay, or does it move?" lets the student choose, so it is one question.
  const choice = match !== null && /^\W*or\b/u.test(match[0]) && !openWord.test(before);
  if (match && asking.test(before) && !choice) at = match.index;
  else for (const join of line.matchAll(urduJoin)) {
    if (urduWord.test(line.slice(0, join.index)) && urduWord.test(line.slice(join.index + join[0].length))) { at = join.index; break; }
  }
  if (at === undefined) return undefined;
  return !needsThought.test(line) && wordCount(line) <= SMALL_PAIR_WORDS ? undefined : at;
}

export const isDouble = (text: string) => secondStart(text.trim()) !== undefined;

/** The first of two questions, when it can stand by itself. A single question comes back as it is. */
export function firstQuestion(text: string): string | undefined {
  const line = text.trim();
  const at = secondStart(line);
  if (at === undefined) return line;
  const first = line.slice(0, at).replace(/[\s,،;]+$/u, "");
  return wordCount(first) >= 3 ? `${first}${/[\p{Script=Arabic}]/u.test(first) ? "؟" : "?"}` : undefined;
}

/** "You said it stops; what happens then?" is a statement and a question. Say them as two short sentences. */
export function splitStatement(text: string): { lead?: string; question: string } {
  const at = text.search(/[;؛]/u);
  if (at < 0 || asking.test(text.slice(0, at).toLowerCase())) return { question: text };
  const question = text.slice(at + 1).trim();
  return { lead: `${text.slice(0, at).trim()}.`, question: question.charAt(0).toUpperCase() + question.slice(1) };
}

const reword = [
  /\b(?:can|could|would|will) you (?:please )?(?:say|explain|put|repeat|rephrase|tell me|ask|mean|reword)\b[^?]*\b(?:simple|simpler|easy|easier|other|different|fewer|clearer) (?:words?|way|wording|terms?|one)\b/u,
  /\bcan you (?:mean|rephrase|reword)\b/u,
  /\bwhat (?:would|do|did) you (?:like|want|need) me to\b/u,
  /\bsay what you(?:'d| would)? (?:like|want)\b/u,
  /^you (?:need|want|asked for|would like|are asking|'re asking)\b/u, /^you're asking\b/u,
  /\b(?:aasaan|aasan|asaan|asan|simple|easy) (?:alfaaz|alfaz|lafzon|words?) (?:mein|me|main)\b.*\b(?:bata|keh|samjha|bol)/u,
];

/** Whether the line asks the student to do the examiner's work, such as putting the question in easier words. */
export const asksToReword = (text: string) => reword.some(pattern => pattern.test(normalizeSpeech(text)));

const opening = (text: string) => normalizeSpeech(text).match(/[\p{L}\p{N}']+/gu)?.slice(0, 2).join(" ");

/** Whether a line begins like one of the latest lines. Hearing "You said" every time sounds like a machine. */
export const startsLikeBefore = (text: string, recent: readonly string[]) => recent.some(line => opening(line) === opening(text));
