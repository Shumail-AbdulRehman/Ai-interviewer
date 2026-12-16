import type { GuideSpeechScript } from "../guide/guidePrompt.js";

// A wh-word may follow a short lead-in ("Under which ...", "According to the guide, what ...").
const englishQuestion = /^(?:(?:[\p{L}\p{N}'-]+ ){0,3}(?:what|why|how|who|whom|whose|which|when|where)|can|could|would|will|do|does|did|is|are|was|were|should|has|have|had)\b/u;
const romanQuestion = /(?:^|[^\p{L}\p{N}])(?:kya|kia|kyun|kyoon|kiun|kyu|kaise|kaisay|kese|kab|kahan|kidhar|kitn[aeiy]|kaun|kon|kaunsa|kaunsi|kaunse|konsa|konsi|konse|kis|kin|kise|kisko|kinhe|kinhein)(?![\p{L}\p{N}])/u;
const urduQuestion = /(?:^|[^\p{L}\p{N}])(?:کیا|کیوں|کیسے|کب|کہاں|کتن[اےی]|کون|کونسا|کونسی|کونسے|کس|کن)(?![\p{L}\p{N}])/u;
export const caseOrClaim = [
  /^(?:if|suppose|imagine|assume|you (?:said|mentioned|suggested)|according to you)\b/u,
  /^(?:agar|farz karein|maan lein|aap ?ne (?:kaha|bola|bataya|zikr kiya)|aap ke (?:hisaab|mutabiq))\b/u,
  /^(?:اگر|فرض کریں|مان لیں|آپ نے (?:کہا|بتایا)|آپ کے (?:حساب سے|مطابق))(?![\p{L}\p{N}])/u,
];
const listTail = /^(?:aur|and|or|ya|اور|یا)(?![\p{L}\p{N}])/u;
const sentenceBreak =/(?<!\d)\.|\.(?!\d)|[!?؟۔…\r\n]/u;
export const arabicScript = /\p{Script=Arabic}/u;
const romanGrammar = /\b(?:aap|agar|hain|hota|hoti|hote|karein|karta|karti|kijiye|rukegi|samajh|chaliye)\b/u;

/** Praise, correction or a verdict. Never allowed. */
export const feedback = [
  /^(?:yes|no|correct|incorrect|right|wrong)\b/u,
  /(?:^|[,،:]\s*)(?:excellent|well done|good job|great job|good answer|not quite)\b/u,
  /\b(?:you(?:'re| are| were)|(?:that|this|it)(?:'s| is| was)|your (?:answer|reasoning|explanation) (?:is|was)) (?:(?:absolutely|exactly|not|quite|partly|partially|completely) )*(?:right|wrong|correct|incorrect|incomplete|mistaken|close)\b/u,
  /\byou got (?:it|that) (?:right|wrong)\b/u,
  /^(?:haan|nahi|nahin|shabash|kyunke|kyun ke|sahi hai|ghalat hai|galat hai)\b/u,
  /\b(?:(?:bilkul|jawab|aap) (?:bilkul )?(?:sahi|sahih|ghalat|galat|durust|theek|correct|incorrect)|(?:sahi|sahih|durust) jawab (?:yeh|ye|hai)|(?:sahi|ghalat|galat|theek) (?:kaha|bola))\b/u,
  /^(?:جی ہاں|ہاں|نہیں|شاباش|دراصل|چونکہ|کیونکہ|صحیح ہے|درست ہے|غلط ہے)(?![\p{L}\p{N}])/u,
  /(?:^|[^\p{L}\p{N}])(?:(?:جواب|بالکل|آپ) (?:بالکل )?(?:صحیح|درست|غلط|ٹھیک)|(?:صحیح|درست) جواب (?:یہ|ہے)|(?:صحیح|درست|غلط|ٹھیک) کہا)(?![\p{L}\p{N}])/u,
];
/** Explaining instead of asking. */
const teaching = [
  /(?:^|[,،]\s*)(?:the )?answer (?:is|would be)\b|\b(?:right|correct|actual) answer (?:is|would be)\b/u,
  /\b(?:let me (?:explain|show|tell)|here(?:'s| is) (?:why|how|the answer)|the reason is|as (?:we|you) know|(?:this|which) means|because (?:it|the|that|a|an))\b/u,
  /^(?:since|because|actually|in fact)\b/u,
  /\b(?:main (?:samjha|bata) (?:deta|deti|doon)|is ?ka matlab|darasal|asal mein)\b/u,
  /(?:^|[^\p{L}\p{N}])(?:میں (?:آپ کو )?(?:سمجھا|بتا) (?:دیتا|دیتی|دوں)|اس کا مطلب)(?![\p{L}\p{N}])/u,
];
const feedbackOrTeaching = [...feedback, ...teaching];

export function normalizeSpeech(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(/[\p{Cf}\p{M}]/gu, "")
    .replace(/[‘’]/gu, "'").replace(/[^\S\r\n]+/gu, " ").trim();
}

export function neutralWording(text: string): boolean {
  return !sentenceBreak.test(text) && !feedbackOrTeaching.some(pattern => pattern.test(text));
}

function hasQuestionForm(text: string): boolean {
  return englishQuestion.test(text) || romanQuestion.test(text) || urduQuestion.test(text);
}

/** A single question, optionally preceded by an attributed claim or hypothetical case. */
export function isNeutralExaminerQuestion(text: string): boolean {
  const normalized = normalizeSpeech(text);
  const body = normalized.replace(/[?؟]$/u, "").trimEnd();
  if (!body || !neutralWording(body)) return false;
  if (body === normalized) return /^(?:why|how|kyun|kyoon|kiun|kyu|کیوں|کیسے)$/u.test(body);

  const comma = body.search(/[,،]/u);
  if (comma < 0) return hasQuestionForm(body);
  const lead = body.slice(0, comma).trimEnd();
  if (caseOrClaim.some(pattern => pattern.test(lead))) return hasQuestionForm(body.slice(comma + 1).trimStart());
  if (hasQuestionForm(lead)) return true;
  // "A, B, aur C ko kaise ...?" is one question over a list, not a setup clause before a question.
  const tail = body.slice(Math.max(body.lastIndexOf(","), body.lastIndexOf("،")) + 1).trimStart();
  return listTail.test(tail) && hasQuestionForm(tail);
}

/** Only release a complete setup clause while waiting for the question itself. */
export function neutralQuestionSetupEnd(text: string): number {
  for (const comma of text.matchAll(/[,،，]/gu)) {
    const lead = normalizeSpeech(text.slice(0, comma.index));
    if (!caseOrClaim.some(pattern => pattern.test(lead)) || !neutralWording(lead)) return 0;
    if (lead.split(" ").length >= 4) return comma.index + 1;
  }
  return 0;
}

export type SpeechContext = { outputLanguage?: "en" | "ur"; speechScript?: GuideSpeechScript };
export type SpeechForm = "english" | GuideSpeechScript;

export function speechForm({ outputLanguage, speechScript = "roman" }: SpeechContext): SpeechForm | undefined {
  if (outputLanguage === "en") return "english";
  if (outputLanguage === "ur") return speechScript;
}

export function matchesLanguage(text: string, form: SpeechForm | undefined, isQuestion = false): boolean {
  const hasRomanUrdu = romanQuestion.test(text) || romanGrammar.test(text);
  switch (form) {
    case "english": return !arabicScript.test(text) && !hasRomanUrdu && (!isQuestion || englishQuestion.test(text));
    case "roman": return !arabicScript.test(text) && hasRomanUrdu;
    case "urdu": return isQuestion ? urduQuestion.test(text) : arabicScript.test(text);
    default: return true;
  }
}

export function startsWithUnresolvedReferent(text: string): boolean {
  const lead = text.replace(/^(?:that|keh?|کہ) /u, "");
  const english = lead.replace(/^(?:(?:so|then) )?(?:(?:what|why|how|when|where) )?(?:(?:does|do|did|is|are|was|were|can|could|would|will|should) )?/u, "");
  if (/^it\b(?! (?:(?:is|would be) )?(?:possible|necessary|better|safe) to\b)/u.test(english)) return true;
  if (/^(?:this|that|these|those)(?:$| (?:is|are|was|were|does|do|did|would|could|can|will|should|happen\w*|work\w*|mean\w*|stop\w*|fail\w*)\b)/u.test(english)) return true;
  if (/^(?:you )?(?:explain|describe|tell me (?:about|why|how)) (?:it|this|that)(?:$| (?:in|again|please)\b)/u.test(english)) return true;

  const roman = lead.replace(/^(?:(?:to|phir) )?(?:aap (?:bata|samjha) sakte hain(?: ke| ki)? )?(?:(?:kya|kyun|kaise) )?/u, "");
  if (/^(?:ais[aei]\b(?! [\p{L}\p{N}]+ (?:mein|ka|ki|ke)\b)|(?:yeh?|woh?) (?:hai|hain|kyun|kya|kaise|hota|hoti|hote|hua|hui|kaam)\b)/u.test(roman)) return true;

  const urdu = lead.replace(/^(?:(?:تو|پھر) )?(?:آپ (?:بتا|سمجھا) سکتے ہیں(?: کہ)? )?(?:(?:کیا|کیوں|کیسے) )?/u, "");
  return /^(?:ایس[اےی](?![\p{L}\p{N}]| [\p{L}\p{N}]+ (?:میں|کا|کی|کے)(?![\p{L}\p{N}]))|(?:یہ|وہ) (?:ہے|ہیں|کیوں|کیا|کیسے|ہوتا|ہوتی|ہوا|کام)(?![\p{L}\p{N}]))/u.test(urdu);
}

/** A prepared or generated question that can be spoken in this language on its own. */
export function isJudgeQuestion(text: string, input: SpeechContext, allowBareProbe = false): boolean {
  if (!isNeutralExaminerQuestion(text)) return false;
  const line = normalizeSpeech(text);
  const form = speechForm(input);
  const body = line.replace(/[?؟]$/u, "").trimEnd();
  if (body.split(" ").length === 1) return allowBareProbe && matchesLanguage(body, form, true);
  const comma = body.search(/[,،]/u);
  const lead = comma < 0 ? body : body.slice(0, comma);
  const setup = caseOrClaim.find(pattern => pattern.test(lead));
  if (!setup) return !startsWithUnresolvedReferent(body) && matchesLanguage(body, form, true);
  return comma >= 0 && !startsWithUnresolvedReferent(lead.replace(setup, "").trimStart())
    && matchesLanguage(lead, form) && matchesLanguage(body.slice(comma + 1).trimStart(), form, true);
}

/** Shorten text to a serialized length, optionally keeping the end as well as the start. */
export function fitText(text: string, limit: number, keepEnd = false): string {
  const line = text.trim().replace(/\s+/gu, " ");
  return fitSerializedText(line, limit, keepEnd);
}

export function fitSerializedText(line: string, limit: number, keepEnd: boolean): string {
  if (JSON.stringify(line).length <= limit + 2) return line;

  // Quotes, backslashes and controls can expand when serialized.
  let length = Math.min(line.length - 1, limit - 1);
  while (length > 0) {
    const tailLength = keepEnd ? Math.ceil(length / 2) : 0;
    const head = line.slice(0, length - tailLength).replace(/[\uD800-\uDBFF]$/u, "");
    const tail = tailLength ? line.slice(-tailLength).replace(/^[\uDC00-\uDFFF]/u, "") : "";
    const excerpt = `${head}…${tail}`;
    const overflow = JSON.stringify(excerpt).length - (limit + 2);
    if (overflow <= 0) return excerpt;
    length -= Math.ceil(overflow / 2);
  }
  return "…";
}
