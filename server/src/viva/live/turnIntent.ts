import type { TurnIntent } from "../contracts/liveTurn.js";
import { toReadableText } from "./hindiScript.js";

const phrases = {
  dont_know: [
    "i don't know", "i dont know", "i do not know", "i have no idea",
    "pata nahi", "nahi pata", "pata nahin", "nahi pta", "mujhe nahi pata", "maloom nahi",
    "mujhe pata nahi", "mujhe maloom nahi", "mujhe nahi maloom", "mujhe nahi pata hai", "mujhe iska nahi pata",
    "پتا نہیں", "پتہ نہیں", "نہیں پتا", "مجھے نہیں پتا", "معلوم نہیں", "مجھے معلوم نہیں",
  ],
  skip_request: [
    "skip", "skip please", "next", "next question", "can we skip this",
    "agla sawal", "agla sawaal", "skip kar dein", "next sawal", "yeh sawal chhor dein", "skip karein",
    "اگلا سوال", "یہ سوال چھوڑ دیں", "اگلا question",
  ],
  repeat_request: [
    "again", "repeat", "repeat please", "please repeat", "say that again", "can you repeat the question",
    "dobara", "phir se", "dobara bol dein", "please dobara", "dobara repeat kar dein",
    "repeat karein", "repeat kar dein", "sawal dobara batayein", "dobara batayein", "phir se batayein", "sawal repeat karein",
    "دوبارہ", "پھر سے", "دوبارہ کہیں", "سوال دوبارہ پڑھیں", "دوبارہ repeat کریں",
  ],
  clarify_request: [
    "what do you mean", "can you rephrase that", "i didn't understand the question",
    "samajh nahi aaya", "samajh nahi aya", "samajh nahin aaya", "sawal samajh nahi aaya",
    "kya matlab", "question samajh nahi aaya", "mujhe samajh nahi aaya", "mujhe samajh nahi aayi", "samajh nahi aayi",
    "mujhe sawal samajh nahi aaya", "mujhe aapka sawal samajh nahi aaya", "aapka sawal samajh nahi aaya",
    "mujhe question samajh nahi aaya",
    "سمجھ نہیں آیا", "سوال سمجھ نہیں آیا", "کیا مطلب",
  ],
  think_time: [
    "let me think", "give me a moment", "one moment please", "i need a moment",
    "ek minute", "aik minute", "soch raha hoon", "soch rahi hoon", "mujhe sochne dein", "main soch raha hoon", "main soch rahi hoon",
    "ایک منٹ", "سوچ رہا ہوں", "سوچ رہی ہوں", "مجھے سوچنے دیں",
  ],
  asks_examiner: [
    "what is the answer", "can you tell me the answer", "is that correct", "is my answer right",
    "how much time do i have left", "can i answer in english",
    "aap batayein", "aap bata dein", "answer kya hai", "jawab kya hai", "is ka jawab kya hai", "aap bataiye", "aap hi batayein",
    "آپ بتائیں", "جواب کیا ہے", "کیا میں انگریزی میں جواب دے سکتا ہوں", "answer کیا ہے",
  ],
} satisfies Record<Exclude<TurnIntent, "answer" | "unclear">, readonly string[]>;

const intentByPhrase = new Map<string, TurnIntent>();
for (const intent of Object.keys(phrases) as (keyof typeof phrases)[]) {
  // Transcripts are matched after they were made readable, so Urdu phrases have to be too.
  for (const phrase of phrases[intent]) intentByPhrase.set(toReadableText(phrase).toLowerCase(), intent);
}

const questionIntents = new Map<string, TurnIntent>([
  ["matlab", "clarify_request"],
  ["sahi hai", "asks_examiner"], ["sahih hai", "asks_examiner"],
]);

const fillers = new Set(["um", "umm", "uh", "uhh", "erm", "hmm", "hm", "hmmm", "ah", "mm", "mhm", "huh"]);
const MAX_TRANSCRIPT_CHARS = 160;

/** Whether the text is only hesitation. The transcription service also invents "Mm-hmm." for a breath or a click. */
export function isHesitation(text: string): boolean {
  const words = toReadableText(text).normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.every(word => fillers.has(word));
}

/** Match only a complete short utterance, ignoring hesitation at its edges. */
export function matchTurnIntent(transcript: string): TurnIntent | null {
  const text = toReadableText(transcript).trim();
  if (text.length > MAX_TRANSCRIPT_CHARS) return null;

  const normalized = text.normalize("NFKC").toLowerCase().replace(/[‘’]/gu, "'")
    .replace(/[\p{Cf}\p{M}]/gu, "");
  const words = normalized.match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu) ?? [];
  const start = words.findIndex(word => !fillers.has(word));
  if (start === -1) return "unclear";

  const end = words.findLastIndex(word => !fillers.has(word));
  const phrase = words.slice(start, end + 1).join(" ");
  return intentByPhrase.get(phrase)
    ?? (/[?؟][\p{P}\s]*$/u.test(normalized) ? questionIntents.get(phrase) : undefined)
    ?? null;
}
