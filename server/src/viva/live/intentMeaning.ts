import type { TurnIntent } from "../contracts/liveTurn.js";

/**
 * What each kind of turn means. The model decides by meaning, so students can say it in their own way and language.
 * The phrases in turnIntent.ts are only a shortcut for the most common words.
 */
export const INTENT_MEANINGS: Readonly<Record<TurnIntent, string>> = {
  answer: "any real attempt to answer, even a poor or unsure one, also when the student adds that they found the question hard",
  clarify_request: "the student does not get what you are asking. They are confused by the question, ask what it or a word in it means, or want it easier, shorter, explained, with an example or in another language. A reply that is only a question about your question belongs here",
  dont_know: "the student understands the question but has no answer",
  repeat_request: "the student did not hear the question or forgot it, and wants to hear the same words again",
  think_time: "the student asks for time, or says they are still thinking",
  skip_request: "the student wants to leave this question and go to another one",
  asks_examiner: "the student asks you for the answer, whether they are right, or about the interview itself",
  unclear: "only noise, or words without any meaning here",
};

export const intentGuide = `Decide the intent by what the student means, not by fixed words. They can say it politely, rudely, in broken sentences, in English, Urdu, Roman Urdu or a mix, and the transcript can have mistakes.
${Object.entries(INTENT_MEANINGS).map(([intent, meaning]) => `  - ${intent}: ${meaning}.`).join("\n")}
  These are descriptions, not a list of allowed words. If a student is confused by the question, never judge it as an answer.`;
