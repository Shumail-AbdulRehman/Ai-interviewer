import assert from "node:assert/strict";
import test from "node:test";
import {
  highlightRuns,
  isUrdu,
  probeTrailSteps,
  reportPollInterval,
  reviewReasonLabels,
  transcriptRuns,
  validateScoreOverride,
} from "../src/lib/studentReportModel.ts";

test("each explanation uses its own highlighted words and exposing question", () => {
  const [opening, firstProbe, secondProbe] = probeTrailSteps([
    {
      kind: "Opening question", question: "How does deletion work?", questionSequence: 1, answerSequence: 2,
      answer: "🙂 Empty it, keep searching.", broke: false,
      highlights: [{ start: 3, end: 11, tone: "wrong" }, { start: 13, end: 27, tone: "wrong" }],
      wrongStatements: [
        { start: 3, end: 11, why: "This breaks the chain.", correctIdea: "Use a tombstone.", exposedByQuestionSequence: 3 },
        { start: 13, end: 27, why: "The search stops.", correctIdea: "Stop at empty slots.", exposedByQuestionSequence: 5 },
      ],
    },
    {
      kind: "Tested the claim", question: "Which slot should you leave?", questionSequence: 3, answerSequence: 4,
      answer: "A tombstone", highlights: [{ start: 0, end: 11, tone: "right" }], broke: true, showsCorrection: true,
    },
    {
      kind: "Tested the claim", question: "Where does the search stop?", questionSequence: 5, answerSequence: 6,
      answer: "Never", highlights: [{ start: 0, end: 5, tone: "wrong" }], broke: true,
      wrongStatements: [
        { start: 0, end: 5, why: "Probing has a stopping condition.", correctIdea: "Stop at an empty slot.", exposedByQuestionSequence: null },
      ],
    },
  ]);
  assert.deepEqual(opening.answerRuns.filter(run => run.tone === "wrong").map(run => run.text), ["Empty it", "keep searching"]);
  assert.deepEqual(opening.explanations.map(({ quote, why, correctIdea, exposingQuestion }) =>
    [quote, why, correctIdea, exposingQuestion]), [
    ["Empty it", "This breaks the chain.", "Use a tombstone.", firstProbe.question],
    ["keep searching", "The search stops.", "Stop at empty slots.", secondProbe.question],
  ]);
  assert.deepEqual(firstProbe.answerRuns, [{ start: 0, text: "A tombstone", tone: "right" }]);
  assert.equal(firstProbe.showsCorrection, true);
  assert.deepEqual(firstProbe.explanations, []);
  assert.deepEqual(secondProbe.explanations.map(({ quote, exposingQuestion }) => [quote, exposingQuestion]), [["Never", null]]);
});

test("highlight offsets split the original answer at UTF-16 indices", () => {
  assert.deepEqual(highlightRuns("🙂 null, then hash", [
    { start: 3, end: 7, tone: "wrong" },
    { start: 14, end: 18, tone: "right" },
  ]), [
    { start: 0, text: "🙂 ", tone: "plain" },
    { start: 3, text: "null", tone: "wrong" },
    { start: 7, text: ", then ", tone: "plain" },
    { start: 14, text: "hash", tone: "right" },
  ]);
});

test("overlapping highlights merge with wrong winning and right resuming after it", () => {
  assert.deepEqual(highlightRuns("abcdefghij", [
    { start: 4, end: 7, tone: "wrong" },
    { start: 1, end: 9, tone: "right" },
    { start: 3, end: 6, tone: "wrong" },
    { start: 7, end: 8, tone: "wrong" },
  ]), [
    { start: 0, text: "a", tone: "plain" },
    { start: 1, text: "bc", tone: "right" },
    { start: 3, text: "defgh", tone: "wrong" },
    { start: 8, text: "i", tone: "right" },
    { start: 9, text: "j", tone: "plain" },
  ]);
});

test("offsets past the answer are clipped and invalid ranges are ignored", () => {
  assert.deepEqual(highlightRuns("abcd", [
    { start: 2, end: 99, tone: "right" },
    { start: -4, end: 1, tone: "wrong" },
    { start: 5, end: 99, tone: "wrong" },
    { start: 2, end: 1, tone: "wrong" },
    { start: 1.5, end: 3, tone: "wrong" },
    { start: NaN, end: 3, tone: "wrong" },
  ]), [
    { start: 0, text: "a", tone: "wrong" },
    { start: 1, text: "b", tone: "plain" },
    { start: 2, text: "cd", tone: "right" },
  ]);
  assert.deepEqual(highlightRuns("", [{ start: -3, end: 5, tone: "right" }]), []);
});

test("score overrides accept only half-point increments from zero to ten", () => {
  for (const score of ["7.3", "10.5", "-0.5", "", "Infinity"]) {
    assert.ok(validateScoreOverride(score, "Checked the transcript").errors?.score, score);
  }
  for (const score of ["0", "7.5", "10"]) {
    assert.deepEqual(validateScoreOverride(score, " Checked the transcript "), {
      body: { score: Number(score), reason: "Checked the transcript" },
    });
  }
});

test("the trimmed reason must be 3 to 500 characters", () => {
  assert.ok(validateScoreOverride("7.5", " OK ").errors?.reason);
  assert.ok(validateScoreOverride("7.5", "a".repeat(501)).errors?.reason);
  assert.ok(validateScoreOverride("7.5", "Yes").body);
  assert.ok(validateScoreOverride("7.5", "a".repeat(500)).body);
});

test("Arabic-script words are detected as Urdu in mixed transcript text", () => {
  assert.equal(isUrdu("اگر سائز prime ہو"), true);
  assert.equal(isUrdu("Roman Urdu only, ۱۲۳؟"), false);
  assert.deepEqual(transcriptRuns("اگر سائز prime ہو"), [
    { start: 0, text: "اگر سائز", urdu: true },
    { start: 8, text: " prime ", urdu: false },
    { start: 15, text: "ہو", urdu: true },
  ]);
});

test("known review codes have plain-language labels and unfamiliar codes share a fallback", () => {
  assert.deepEqual(reviewReasonLabels(["batch_stt_fallback", "interviewer_fault", "low_confidence", "unverified_quote", "new_code", "other"]), [
    "At least one answer needed a backup transcription.",
    "The examiner had a technical problem, so some follow-up questions were not asked.",
    "The examiner was less sure about at least one topic.",
    "A quote could not be matched to the transcript.",
    "This report needs a manual check.",
  ]);
});

test("only a report being marked polls every five seconds", () => {
  assert.equal(reportPollInterval("marking"), 5000);
  assert.equal(reportPollInterval("marking_failed"), false);
  assert.equal(reportPollInterval("marked"), false);
  assert.equal(reportPollInterval(undefined), false);
});
