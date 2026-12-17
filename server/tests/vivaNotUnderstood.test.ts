import assert from "node:assert/strict";
import { test } from "node:test";
import { turnIntentSchema } from "../src/viva/contracts/liveTurn.js";
import { INTENT_MEANINGS, intentGuide } from "../src/viva/live/intentMeaning.js";
import { buildExaminerPrompt } from "../src/viva/live/examinerPrompt.js";
import { matchTurnIntent } from "../src/viva/live/turnIntent.js";
import { startTopic } from "../src/viva/live/coverage.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const unlisted = [
  "I'm not following you here, it sounds complicated",
  "sorry that went over my head",
  "the question is confusing me a bit",
  "hmm which part are you talking about",
  "that word you used, what is it supposed to mean",
  "could it be put a little more simply for me",
  "honestly no clue what you want to know from me",
  "yaar yeh sawal thora mushkil alfaaz mein hai",
  "aap poochna kya chah rahe hain",
  "mere palle nahi para kuch bhi",
  "thora khol kar bata dein sawal ko",
  "Urdu mein samjha dein ke poochna kya hai",
  "سوال میری سمجھ سے باہر ہے",
  "آپ کیا پوچھنا چاہ رہے ہیں",
  "ذرا آسان کر کے پوچھ لیں",
];

test("every kind of turn has a meaning, and the model gets all of them", () => {
  const [topic] = buildTopicGuide().topics;
  const { instructions } = buildExaminerPrompt({
    topic, exchanges: [], currentQuestion: "What is the purpose of a tombstone?", latestAnswer: unlisted[0], points: startTopic(topic).points,
    targets: [], mayFollowUp: true, lastChance: false, revisiting: false, earlierTopics: [], secondsLeft: 300, recentLines: [],
    angle: "ask_why", scene: "a small shop", outputLanguage: "en", speechScript: "roman", examinerGender: "neutral",
  });
  assert.ok(instructions.includes(intentGuide));
  for (const intent of turnIntentSchema.options) {
    assert.ok(INTENT_MEANINGS[intent].length > 20, intent);
    assert.ok(instructions.includes(`- ${intent}: ${INTENT_MEANINGS[intent]}.`), intent);
  }
  assert.match(instructions, /not by fixed words/);
  assert.match(instructions, /Urdu, Roman Urdu or a mix/);
});

test("requests that are in no list go to the model instead of being decided by words", () => {
  for (const said of unlisted) assert.equal(matchTurnIntent(said), null, said);
});

test("the most common words are still understood at once", () => {
  for (const said of ["Can you rephrase that?", "What do you mean?"]) assert.equal(matchTurnIntent(said), "clarify_request", said);
});
