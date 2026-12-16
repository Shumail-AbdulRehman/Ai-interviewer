import assert from "node:assert/strict";
import { test } from "node:test";
import type { TurnIntent } from "../src/viva/contracts/liveTurn.js";
import { matchTurnIntent } from "../src/viva/live/turnIntent.js";

const examples = {
  dont_know: [
    "I don't know.", "I DON’T KNOW!", "I dont know", "I do not know", "I have no idea",
    "मुझे नहीं पता", "पता नहीं।", "Pata nahi", "nahi pata", "Maloom nahi", "mujhe nahi pata",
    "مَعلُوم نہیں۔", "مجھے نہیں پتا", "پتہ نہیں",
  ],
  skip_request: [
    "Skip", "next", "Can we skip this?", "Next question, uh",
    "अगला सवाल", "स्किप करें", "Agla sawal", "agla sawaal", "skip kar dein", "اگلا سوال", "یہ سوال چھوڑ دیں۔", "اگلا question",
  ],
  repeat_request: [
    "Repeat", "Again?", "Um, please repeat.", "Can you repeat the question?",
    "दोबारा", "फिर से", "सवाल दोबारा बताएं", "Dobara", "Phir se", "please dobara", "دوبارہ", "پھر سے؟", "دوبارہ repeat کریں۔",
  ],
  clarify_request: [
    "मुझे आपका सवाल समझ नहीं आया", "समझ नहीं आया।", "मतलब?", "What do you mean?", "I didn’t understand the question.", "Samajh nahi aaya", "Matlab?",
    "question samajh nahi aaya", "سمجھ نہیں آیا", "مطلب؟", "سوال سمجھ نہیں آیا",
  ],
  think_time: [
    "एक मिनट", "मैं सोच रहा हूँ", "मुझे सोचने दें", "Let me think.", "Give me a moment", "Umm, I need a moment.", "Ek minute", "Soch raha hoon",
    "Soch rahi hoon", "ایک منٹ", "سوچ رہا ہوں", "مجھے سوچنے دیں۔",
  ],
  asks_examiner: [
    "Can you tell me the answer?", "Can I answer in English?", "How much time do I have left?",
    "आप बताएं", "जवाब क्या है?", "Aap batayein", "Answer kya hai", "Sahi hai?", "آپ بتائیں", "صحیح ہے؟", "answer کیا ہے؟",
  ],
  unclear: ["", " \n\t ", "…؟!", "Umm, uh, hmm…", "آہ، آہ", "\u200f"],
} satisfies Record<Exclude<TurnIntent, "answer">, readonly string[]>;

for (const [intent, transcripts] of Object.entries(examples)) {
  for (const transcript of transcripts) {
    test(`matches ${JSON.stringify(transcript)} as ${intent}`, () => {
      assert.equal(matchTurnIntent(transcript), intent);
    });
  }
}

const genuineAnswers = [
  "मुझे नहीं पता exact index, लेकिन next slot check करते हैं",
  "अगला सवाल hash table के size पर depend करता है",
  "समझ नहीं आया तो tombstone लगाना चाहिए",
  "I don't know the exact load factor, but the table doubles once that threshold is passed.",
  "I don't know. Actually, we can keep searching until we find an empty slot.",
  "The search moves on to the next slot until it finds a match.",
  "Next, the algorithm increments the index.",
  "We skip tombstones but stop at the first empty slot.",
  "Skip the occupied slot.",
  "Repeat the lookup until the key matches.",
  "Hash it again with the new table size.",
  "We use repeat to run the loop at least once.",
  "What do you mean by empty? A tombstone is different from an empty slot.",
  "Let me think. You need a marker to preserve the probe chain.",
  "Pata nahi exact index, lekin next slot check karte hain.",
  "Agla sawal hash table ke size par depend karta hai.",
  "Dobara hash karna parta hai.",
  "Phir se search karein to key mil jayegi.",
  "Matlab tombstone pe search nahi rukti.",
  "Ek minute mein yeh algorithm kitni keys check karta hai size pe depend karta hai.",
  "Sahi hai, lekin yahan slot occupied hai.",
  "معلوم نہیں کون سا index ہے لیکن اگلا slot دیکھتے ہیں۔",
  "دوبارہ search کریں تو key مل جاتی ہے۔",
  "سوال سمجھ نہیں آیا لیکن tombstone اسی جگہ رکھتے ہیں۔",
  "ایک منٹ میں کتنی بار چلے گا یہ input پر منحصر ہے۔",
];

for (const transcript of genuineAnswers) {
  test(`leaves an answer with trigger words for the judge: ${transcript}`, () => {
    assert.equal(matchTurnIntent(transcript), null);
  });
}

test("leaves ambiguous statements and conflicting requests for the judge", () => {
  for (const transcript of ["Sahi hai.", "صحیح ہے۔", "matlab", "مطلب", "please repeat or skip", "again2"]) {
    assert.equal(matchTurnIntent(transcript), null, transcript);
  }
});

test("leaves a long utterance for the judge even if it ends with an isolated trigger", () => {
  assert.equal(matchTurnIntent(`${"um, ".repeat(50)}next`), null);
});
