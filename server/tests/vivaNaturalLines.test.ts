import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import type { ResponseStreamEvent } from "openai/resources/responses/responses";
import { startTopic } from "../src/viva/live/coverage.js";
import { buildExaminerPrompt, checkSpokenLine, type ExaminerInput } from "../src/viva/live/examinerPrompt.js";
import { createExaminerTurn } from "../src/viva/live/examinerTurn.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const [topic] = buildTopicGuide().topics;
const points = startTopic(topic).points;
const input = (changes: Partial<ExaminerInput> = {}): ExaminerInput => ({
  topic, exchanges: [], currentQuestion: "What is the purpose of a tombstone?", latestAnswer: "The slot has to be marked.", points,
  targets: Object.keys(points), mayFollowUp: true, lastChance: false, revisiting: false, earlierTopics: [], secondsLeft: 300,
  recentLines: [], angle: "compare", scene: "a bus stop", outputLanguage: "en", speechScript: "roman", examinerGender: "neutral", ...changes,
});
const decision = '{"intent":"answer","verdict":"partly","move":"target_gap","target":"p2","gap":"why"}';

async function say(parts: string[], changes?: Partial<ExaminerInput>) {
  const queue = [...parts];
  const heard: string[] = [];
  const steps: number[] = [];
  const run = createExaminerTurn({ model: "test", slowMs: 1_000, timeoutMs: 2_000, now: () => new Date(0), ai: { responses: { async create() {
    return (async function* () {
      while (queue.length) {
        yield { type: "response.output_text.delta", delta: queue.shift()! } as ResponseStreamEvent;
        await setImmediate();
        steps.push(heard.length);
      }
      yield { type: "response.completed" } as ResponseStreamEvent;
    })();
  } } } })(input(changes));
  run.onSpeech(text => heard.push(text));
  for (let turn = 0; turn < parts.length + 4; turn++) await setImmediate();
  return { heard, steps };
}

test("a line with two questions is spoken as its first one", async () => {
  assert.deepEqual(checkSpokenLine("Okay, so it is marked. What does a search do there, and how does an insert use it?", input()),
    { mirror: "Okay, so it is marked.", question: "What does a search do there?" });
  assert.deepEqual(checkSpokenLine("What does a search do there? What about an insert?", input()), { mirror: undefined, question: "What does a search do there?" });
  const { heard } = await say([`${decision}\n`, "What does a search do there, ", "and why does it help?\n[]"]);
  assert.deepEqual(heard, ["What does a search do there?"]);
});

test("a statement and a question in one sentence are spoken as two", () => {
  assert.deepEqual(checkSpokenLine("You said the slot is marked; what does a search do there, and why does that help?", input()),
    { mirror: "You said the slot is marked.", question: "What does a search do there?" });
});

test("an opening that was used just now is left out before any sound", async () => {
  const recentLines = ["You said it is empty. Where does a search go?", "Why does that happen?"];
  const line = ["You said the slot is marked. ", "What does a search do at that slot?\n[]"];
  const { heard, steps } = await say([`${decision}\n`, ...line], { recentLines });
  assert.deepEqual(heard, ["What does a search do at that slot?"]);
  assert.equal(steps[1], 0);
  assert.deepEqual((await say([`${decision}\n`, ...line])).heard, ["You said the slot is marked.", "What does a search do at that slot?"]);
});

test("the opening stays when the question is not clear without it", async () => {
  const { heard } = await say([`${decision}\n`, "You said the slot is marked. ", "Why does it work?\n[]"], { recentLines: ["You said it is empty. Why?"] });
  assert.deepEqual(heard, ["You said the slot is marked.", "Why does it work?"]);
});

test("a long opening is dropped and a long question is refused", () => {
  const long = "You said the slot has to keep a mark so that every later key on the same path stays there.";
  assert.deepEqual(checkSpokenLine(`${long} What does a search do at that slot?`, input()), { question: "What does a search do at that slot?" });
  assert.equal(checkSpokenLine("What would a search do at the marked slot when many other keys were placed after it in the very same long table?", input()).problem, "long");
});

test("the examiner never asks the student to do the rewording", () => {
  assert.equal(checkSpokenLine("Can you say it in simpler words?", input()).question, undefined);
});

test("the model hears how it spoke, which kind of question to prefer and which place to use", () => {
  const recentLines = ["One?", "Two?", "Three?"];
  const { instructions, input: sent } = buildExaminerPrompt(input({ recentLines }));
  const data = JSON.parse(sent);
  assert.deepEqual([data.recentLines, data.angle, data.scene], [["Two?", "Three?"], "compare", "a bus stop"]);
  assert.match(instructions, /ONE thing only/);
  assert.match(instructions, /at most 16 words/);
});
