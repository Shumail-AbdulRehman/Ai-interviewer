import assert from "node:assert/strict";
import { test } from "node:test";
import { highlightSpans, verifyQuote, type QuoteMatch, type TranscriptMessage } from "../src/viva/quotes.js";
import { buildTranscript } from "./vivaFixtures.js";

function assertMatch(answer: string, match: QuoteMatch, original: string) {
  const start = answer.indexOf(original);
  assert.notEqual(start, -1);
  assert.deepEqual(match, { found: true, start, end: start + original.length });
}

function answer(content: string): TranscriptMessage[] {
  return [{ sequence: 1, role: "USER", content }];
}

test("an exact quote returns offsets in the numbered student answer", () => {
  const transcript = buildTranscript();
  const quote = "search phir bhi chalti rahegi";
  assertMatch(transcript[1].content, verifyQuote(transcript, 2, quote), quote);
});

test("Roman Urdu matches across case, punctuation and whitespace changes", () => {
  const original = "EMPTY, \t kar do";
  const text = "Slot ko " + original + ".";
  assertMatch(text, verifyQuote(answer(text), 1, "empty kar do!"), original);
});

test("Urdu script quotes preserve offsets around Urdu punctuation and an emoji", () => {
  const original = "خالی جگہ، پر تلاش رک جاتی ہے";
  const text = "🗣️ جی، " + original + "۔";
  assertMatch(text, verifyQuote(answer(text), 1, "خالی جگہ پر تلاش رک جاتی ہے"), original);
});

test("canonically equivalent Urdu letters preserve the decomposed answer's offsets", () => {
  const original = "ا\u0653پ سمجھ گئے";
  const text = "جی، " + original + "۔";
  assertMatch(text, verifyQuote(answer(text), 1, "آپ سمجھ گئے"), original);
});

test("a paraphrase and a substring of a single word are rejected", () => {
  const transcript = buildTranscript();
  assert.deepEqual(verifyQuote(transcript, 2, "set it to empty"), { found: false });
  assert.deepEqual(verifyQuote(transcript, 2, "empt"), { found: false });
});

test("a quote in another student answer or an examiner question is rejected", () => {
  const transcript = buildTranscript();
  assert.deepEqual(verifyQuote(transcript, 2, "Tombstone lagana chahiye"), { found: false });
  assert.deepEqual(verifyQuote(transcript, 3, "Ab C search karein"), { found: false });
  assert.deepEqual(verifyQuote(transcript, 999, "Slot ko empty kar do"), { found: false });
});

test("quote verification rejects punctuation-only text and uses the first whole-word occurrence", () => {
  const text = "Resizing: size changes. Size changes again.";
  const transcript = answer(text);
  assert.deepEqual(verifyQuote(transcript, 1, "?!"), { found: false });
  assertMatch(text, verifyQuote(transcript, 1, "size changes"), "size changes");
});

test("highlights use verified original offsets and retain tones in text order", () => {
  const text = "Set it to NULL. Actually, leave a tombstone.";
  const highlights = highlightSpans(text, [
    { text: "leave a tombstone", tone: "right" },
    { text: "fabricated quote", tone: "wrong" },
    { text: "set it to null", tone: "wrong" },
  ]);
  assert.deepEqual(highlights, [
    { start: 0, end: 14, tone: "wrong" },
    { start: 26, end: 43, tone: "right" },
  ]);
  assert.deepEqual(highlights.map(({ start, end }) => text.slice(start, end)), ["Set it to NULL", "leave a tombstone"]);
});
