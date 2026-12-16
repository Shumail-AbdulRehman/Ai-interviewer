import assert from "node:assert/strict";
import { test } from "node:test";
import { englishWords } from "../src/viva/live/hindiEnglishWords.js";
import { endsUnfinished, toReadableAnswer, toReadableText } from "../src/viva/live/hindiScript.js";

test("stored phrases become readable Roman Urdu", () => {
  for (const [hindi, roman] of [
    ["मुझे नहीं पता", "mujhe nahi pata"],
    ["मुझे आपका सवाल समझ नहीं आया।", "mujhe aapka sawal samajh nahi aaya."],
    ["क्योंकि इसमें समय लगता है", "kyunke is mein samay lagta hai"],
    ["यह काम करता है ।", "yeh kaam karta hai."],
    ["ज़रूरत", "zaroorat"],
  ]) {
    const actual = toReadableText(hindi);
    if (roman.includes("kaam")) assert.match(actual, /^yeh k(?:aa|a)m karta hai\.$/u);
    else if (roman === "zaroorat") assert.match(actual, /^zaroo?rat$/u);
    else assert.equal(actual, roman);
    assert.doesNotMatch(actual, /\p{Script=Devanagari}/u);
  }
});

test("English terms and Roman Urdu are unchanged, including in a mixed sentence", () => {
  assert.equal(toReadableText("Hash table में collision होता है"), "Hash table mein collision hota hai");
  for (const text of ["A tombstone keeps the probe chain.", "Slot ko empty kar do", ""]) {
    assert.equal(toReadableText(text), text);
  }
});

test("Urdu script becomes Roman Urdu, with English words in English", () => {
  for (const [urdu, roman] of [
    ["مجھے نہیں پتا۔", "mujhe nahi pata."],
    ["جب load factor زیادہ ہو جائے تو ہمیں table کو resize کرنا پڑتا ہے", "jab load factor zyada ho jaye to humein table ko resize karna parta hai"],
    ["ہیش ٹیبل میں کولیژن ہوتا ہے، کیونکہ دو کیز ایک سلاٹ پر آتی ہیں", "hash table mein collision hota hai, kyunke do keys ek slot par aati hain"],
    ["کیا آپ نے یہ سوال سمجھا؟", "kya aap ne yeh sawal samjha?"],
    ["ہم نے اس کو delete کیا ہے", "hum ne is ko delete kiya hai"],
    ["جب ہم کی کو delete کریں", "jab hum key ko delete karein"],
    ["۱۴ سلاٹس", "14 slots"],
  ]) assert.equal(toReadableText(urdu), roman);
  // Words that are in no list are spelled by their letters.
  assert.match(toReadableText("ٹمٹو گلوکاروں"), /^[a-z]+ [a-z]+$/u);
});

test("nothing a student says is shown in Hindi or Urdu letters", () => {
  const letters = [[0x0900, 0x097F], [0x0600, 0x06FF]].map(([from, to]) => Array.from({ length: to - from + 1 }, (_, index) => String.fromCodePoint(from + index)));
  for (const alphabet of letters) {
    for (const letter of alphabet) assert.doesNotMatch(toReadableText(`a ${letter} ${alphabet[0x28]}${letter}${alphabet[0x2A]} b`), /[\u0900-\u097F\u0600-\u06FF]/u);
  }
});

test("a trailing joining word or filler shows an unfinished sentence in every script", () => {
  for (const text of ["we need it because", "We use it because...", "search rukti hai kyunke", "matlab", "तो search रुकती है क्योंकि", "سرچ رکتی ہے کیونکہ", "it stops, umm", "pehle key aur,"]) {
    assert.equal(endsUnfinished(text), true, text);
  }
  for (const text of ["The search stops at the empty slot.", "C nahi milegi", "मुझे नहीं पता", "", "kyun?", "tombstone lagana chahiye"]) {
    assert.equal(endsUnfinished(text), false, text);
  }
});

test("English words written in Hindi letters come back in English, and Urdu words stay Urdu", () => {
  assert.equal(
    toReadableText("मुझे लगता है कि हैश टेबल में कोलिजन तब होता है जब दो कीज़ एक ही इंडेक्स पर आ जाएँ"),
    "mujhe lagta hai ke hash table mein collision tab hota hai jab do keys ek hi index par aa jayein",
  );
  assert.equal(toReadableText("बाइनरी सर्च की कॉम्प्लेक्सिटी लॉग एन होती है"), "binary search ki complexity log n hoti hai");
  const spellings = englishWords.map(([word]) => word.normalize("NFD"));
  assert.equal(new Set(spellings).size, spellings.length, "a spelling stands for one English word");
});

test("marked parts keep covering the same words after the conversion", () => {
  const text = "Slot को empty कर दो, search फिर भी चलती रहेगी ।";
  const quote = "search फिर भी चलती रहेगी";
  const start = text.indexOf(quote);
  const first = { start: 0, end: 4, tone: "right" };
  const answer = toReadableAnswer(text, [first, { start, end: start + quote.length, tone: "wrong" }]);
  assert.doesNotMatch(answer.text, /\p{Script=Devanagari}/u);
  const [slot, wrong] = answer.spans;
  assert.equal(answer.text.slice(slot.start, slot.end), "Slot");
  assert.match(answer.text.slice(wrong.start, wrong.end), /^search phir bhi \w+ \w+$/u);
  assert.equal(wrong.tone, "wrong");

  const roman = "Slot ko empty kar do.";
  assert.deepEqual(toReadableAnswer(roman, [first]), { text: roman, spans: [first] });
  // A mark that starts or ends inside a word covers the whole word.
  const inside = toReadableAnswer("मुझे नहीं पता", [{ start: 6, end: 7 }]);
  assert.equal(inside.text.slice(inside.spans[0].start, inside.spans[0].end), "nahi");
});
