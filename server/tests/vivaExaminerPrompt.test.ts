import assert from "node:assert/strict";
import { test } from "node:test";
import { buildExaminerPrompt, checkSpokenLine, type ExaminerInput } from "../src/viva/live/examinerPrompt.js";
import { startTopic } from "../src/viva/live/coverage.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const [topic] = buildTopicGuide().topics;
const points = startTopic(topic).points;
export function examinerInput(overrides: Partial<ExaminerInput> = {}): ExaminerInput {
  return {
    topic, exchanges: [], currentQuestion: "What is the purpose of a tombstone?", latestAnswer: "The slot can't just be empty, it has to be marked.",
    points, targets: Object.keys(points), mayFollowUp: true, lastChance: false, revisiting: false, earlierTopics: [], secondsLeft: 300,
    outputLanguage: "en", speechScript: "roman", examinerGender: "neutral", ...overrides,
  };
}
const check = (line: string, overrides?: Partial<ExaminerInput>) => checkSpokenLine(line, examinerInput(overrides));

test("natural replies for each kind of answer are accepted", () => {
  for (const line of [
    "You said the slot can't just be empty. What goes wrong if it is?", // half answer
    "Okay, so you'd just set it to empty. Suppose C was placed after A, what would a lookup for C give you?", // wrong claim
    "Can you give me an example from your own table?", // memorised
    "When you say marked, what do you actually mean by that?", // vague
    "What if the whole table is full of tombstones, how would an insert behave?", // strong
    "Hmm, okay. And how does that help?",
    "Earlier you said the slot is marked because the next key needs it. Which key do you mean?",
    "Walk me through it: where does an insert go first?",
  ]) {
    const checked = check(line);
    assert.equal(checked.problem, undefined, `${line} → ${checked.problem}`);
    assert.ok(checked.question);
  }
});

test("Urdu replies are accepted in the configured script only", () => {
  const roman = "Aap ne kaha slot mark hota hai. Agar mark na karein to kya hoga?";
  const urdu = "آپ نے کہا slot mark ہوتا ہے۔ اگر mark نہ کریں تو کیا ہوگا؟";
  assert.ok(check(roman, { outputLanguage: "ur" }).question);
  assert.ok(check(urdu, { outputLanguage: "ur", speechScript: "urdu" }).question);
  assert.equal(check(roman).problem, "language");
  assert.equal(check(urdu, { outputLanguage: "ur" }).problem, "language");
});

test("praise or correction is dropped and a good question is kept", () => {
  for (const line of [
    "Great point. What goes wrong in a lookup if the slot is empty?",
    "That's correct. What goes wrong in a lookup if the slot is empty?",
    "Good, so what goes wrong in a lookup if the slot is empty?",
    "Unfortunately you missed something. What goes wrong in a lookup if the slot is empty?",
    "A tombstone lets every later key stay reachable. What goes wrong in a lookup if the slot is empty?",
  ]) {
    const { mirror, question, problem } = check(line);
    assert.equal(mirror, undefined, line);
    assert.equal(question, "What goes wrong in a lookup if the slot is empty?", line);
    assert.equal(problem, undefined, line);
  }
});

test("a bad question is named as the failing part while its clause survives", () => {
  for (const [line, problem] of [
    ["You said it has to be marked. Is it right that you were wrong?", "wording"],
    ["You said it has to be marked. Tell me more.", "wording"],
    ["You said it has to be marked. Why? And how does a lookup use it?", "wording"],
    ["You said it has to be marked. What is the purpose of a tombstone?", "repeated"],
    ["You said it has to be marked. Does emptying it break later searches?", "hint"],
  ] as const) {
    const checked = check(line);
    assert.equal(checked.question, undefined, line);
    assert.equal(checked.problem, problem, line);
  }
  assert.equal(check("You said it has to be marked. Tell me more.").mirror, "You said it has to be marked.");
});

test("a question with no clear subject needs a clause before it", () => {
  assert.equal(check("Why does it work?").problem, "wording");
  assert.ok(check("You said the slot is marked. Why does it work?").question);
});

test("an over-long reply keeps only its question", () => {
  const long = `You said ${"the slot has to be marked and ".repeat(8)}so on. What would a lookup do there?`;
  assert.deepEqual(check(long), { question: "What would a lookup do there?" });
  assert.equal(check(`What ${"about the slot and ".repeat(12)}the key?`).problem, "long");
});

test("the student's own words are never treated as a hint", () => {
  const latestAnswer = "Emptying it breaks the later searches";
  assert.ok(check("You said emptying it breaks later searches. Which key would be lost?", { latestAnswer }).mirror);
});

test("the longest conversation stays within the size limit and keeps the newest exchange whole", () => {
  const exchanges = Array.from({ length: 30 }, (_, index) => ({ question: `Question ${index}? ${"q".repeat(900)}`, answer: `${"word ".repeat(900)}${index}` }));
  exchanges.push({ question: "What is the newest question?", answer: "This is the newest answer." });
  const wide = { ...topic, understandingPoints: Array.from({ length: 4 }, (_, index) => ({ id: `point-${index}`, text: "x".repeat(2_000) })) };
  const prompt = buildExaminerPrompt(examinerInput({
    topic: wide, points: startTopic(wide).points, exchanges, latestAnswer: `start ${"long ".repeat(3_000)} end`, earlierTopics: Array(12).fill("y".repeat(500)),
  }));
  assert.ok(prompt.input.length < 12_000, String(prompt.input.length));
  const sent = JSON.parse(prompt.input);
  assert.equal(sent.conversation.length, 7);
  assert.deepEqual(sent.conversation.at(-1), { examiner: "What is the newest question?", student: "This is the newest answer." });
  assert.match(sent.latestAnswer, /^start .*…?.* end$/u);
  assert.deepEqual(sent.points.map((point: { id: string }) => point.id), ["p1", "p2", "p3", "p4"]);
});

test("the prompt carries status, targets and the limits the server set", () => {
  const sent = JSON.parse(buildExaminerPrompt(examinerInput({
    points: { ...points, "tombstone-rules": { status: "partly", note: "it stays marked", asked: 1 } },
    targets: ["tombstone-rules"], mayFollowUp: false, lastChance: true,
  })).input);
  assert.deepEqual(sent.points[1], { id: "p2", idea: topic.understandingPoints[1].text, status: "partly", note: "it stays marked" });
  assert.deepEqual([sent.targets, sent.mayFollowUp, sent.lastChance], [["p2"], false, true]);
});
