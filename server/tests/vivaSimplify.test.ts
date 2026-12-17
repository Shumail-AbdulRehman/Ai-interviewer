import assert from "node:assert/strict";
import { test } from "node:test";
import type { ResponseCreateParamsNonStreaming } from "openai/resources/responses/responses";
import { createSimplifier, simplerProblem, type SimplifyInput } from "../src/viva/live/simplify.js";
import { startTopic } from "../src/viva/live/coverage.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const [topic] = buildTopicGuide().topics;
const original = "What is the purpose of a tombstone in this table?";
const input = (changes: Partial<SimplifyInput> = {}): SimplifyInput => ({
  topic, exchanges: [], currentQuestion: original, latestAnswer: "I am lost", earlierTopics: [], points: startTopic(topic).points,
  scene: "a school library", outputLanguage: "en", speechScript: "roman", examinerGender: "neutral", step: 1, wordings: [original],
  targetPointId: topic.understandingPoints[0].id, ...changes,
});
const never = new AbortController().signal;

function model(answer: string | Error | "never", timeoutMs = 1_000) {
  const requests: ResponseCreateParamsNonStreaming[] = [];
  const simplify = createSimplifier({
    model: "test", timeoutMs,
    ai: { responses: { async create(params) {
      requests.push(params);
      if (answer === "never") return new Promise(() => {});
      if (answer instanceof Error) throw answer;
      return { output_text: answer };
    } } },
  });
  return { simplify, requests };
}

test("each step asks for its own kind of help and sends what was tried", async () => {
  const good = { 1: "When you take a key out, what do you leave there?", 2: "Think of a library shelf with a gap. In the same way, what do you leave in the table?", 3: "Let's take it in small parts. Which slot changes first?" };
  const seen: string[] = [];
  for (const step of [1, 2, 3] as const) {
    const { simplify, requests } = model(`"${good[step]}"`);
    assert.deepEqual(await simplify(input({ step, wordings: [original, "What does a tombstone do?"] }), never), { text: good[step] });
    const sent = JSON.parse(requests[0].input as string);
    assert.deepEqual([sent.originalQuestion, sent.heardWordings.length, sent.studentSaid, sent.scene], [original, 2, "I am lost", "a school library"]);
    assert.deepEqual(sent.neverSay, [topic.understandingPoints[0].text]);
    seen.push(requests[0].instructions!);
  }
  assert.equal(new Set(seen).size, 3);
  assert.match(seen[0], /SAME question/);
  assert.match(seen[1], /example/);
  assert.match(seen[2], /only the first part/);
  for (const instructions of seen) assert.match(instructions, /Never ask about another idea or an easier idea/);
});

test("a wording that does not help is refused", () => {
  for (const [line, problem] of [
    [original, "question"], // the same again
    ["What is the purpose of this tombstone in a table?", "question"], // nearly the same
    ["Can you say it in easy words?", "question"], // gives the job to the student
    ["What is a tombstone, and how does it help a search?", "question"], // two things
    ["What is it? Why is it there?", "question"],
    ["A tombstone marks a slot.", "question"], // no question
    ["Good try. What do we leave in the slot?", "question"], // praise
    ["Tombstone ka kaam kya hai aur ye kyun hota hai?", "question"], // wrong language
    [`What ${"do we leave in that slot ".repeat(6)}there?`, "question"], // long
    ["Does emptying it break later searches?", "hint"],
  ] as const) assert.equal(simplerProblem(line, input()), problem, line);
});

test("an explanation of a word and a short example are fine", () => {
  for (const line of [
    "Purpose means the job it does. What job does the tombstone do?",
    "Think of a shelf in a library. One book is gone. What do you put in its place in the table?",
    "When a key is gone, what stays in its slot?",
  ]) assert.equal(simplerProblem(line, input()), undefined, line);
});

test("a broken or slow model gives a reason in time", async () => {
  assert.deepEqual(await model(new Error("down")).simplify(input(), never), { problem: "provider" });
  const started = performance.now();
  // Without a running timer the test process could end before the limit.
  const alive = setInterval(() => {}, 10);
  assert.deepEqual(await model("never", 50).simplify(input(), never), { problem: "timeout" });
  clearInterval(alive);
  assert.ok(performance.now() - started < 1_000);
  const left = new AbortController();
  const waiting = model("never").simplify(input(), left.signal);
  left.abort();
  assert.deepEqual(await waiting, { problem: "cancelled" });
});
