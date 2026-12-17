import assert from "node:assert/strict";
import { test } from "node:test";
import { phraseText, phraseVariants, type PhraseFamily } from "../src/viva/audio/phrases.js";
import { hardWords } from "../src/viva/guide/hardWords.js";
import { asksToReword } from "../src/viva/live/oneQuestion.js";

const families = ["greeting", "simpler", "move_on", "transition", "reassurance", "holding", "think_time", "ask_again", "decline"] as const satisfies readonly PhraseFamily[];
const forms = [["en", "roman"], ["ur", "roman"], ["ur", "urdu"]] as const;

test("every group has three different versions in each form", () => {
  for (const family of families) for (const [language, script] of forms) {
    const texts = phraseVariants(family, language, script, "neutral").map(variant => phraseText(variant));
    assert.equal(new Set(texts).size, 3, `${family} ${script}`);
    assert(texts.every(text => /\p{Script=Arabic}/u.test(text) === (script === "urdu")), `${family} ${script}`);
  }
});

test("the lines for a student who did not understand are kind and say nothing about marks", () => {
  for (const family of ["simpler", "move_on"] as const) {
    for (const variant of phraseVariants(family, "en", "roman", "neutral")) {
      const text = phraseText(variant);
      assert.doesNotMatch(text, /\b(?:marks?|score|wrong|correct|great|well done|fail|simple question|easy question)\b/iu);
      assert.deepEqual(hardWords(text), []);
      assert(!asksToReword(text) && text.split(" ").length <= 14, text);
    }
  }
});

test("every greeting says that the student may ask when a question is not clear, and stays short", () => {
  for (const variant of phraseVariants("greeting", "en", "roman", "neutral")) {
    const text = phraseText(variant, "Sara");
    assert.match(text, /not clear|don’t get a question/);
    assert(text.split(" ").length <= 25, text);
  }
});
