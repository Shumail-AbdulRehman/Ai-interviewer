import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { test, type TestContext } from "node:test";
import type { ResponseStreamEvent } from "openai/resources/responses/responses";
import type { PointUpdate } from "../src/viva/contracts/coverage.js";
import { startTopic } from "../src/viva/live/coverage.js";
import type { ExaminerInput } from "../src/viva/live/examinerPrompt.js";
import { createExaminerTurn, type ExaminerReply } from "../src/viva/live/examinerTurn.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const [topic] = buildTopicGuide().topics;
const points = startTopic(topic).points;
const input: ExaminerInput = {
  topic, exchanges: [], currentQuestion: "What is the purpose of a tombstone?", latestAnswer: "The slot has to be marked.",
  points, targets: Object.keys(points), mayFollowUp: true, lastChance: false, revisiting: false, earlierTopics: [], secondsLeft: 300, recentLines: [], angle: "ask_why", scene: "a small shop",
  outputLanguage: "en", speechScript: "roman", examinerGender: "neutral",
};
const decision = '{"intent":"answer","verdict":"partly","move":"target_gap","target":"p2","gap":"why"}';
const lead = "You said the slot has to be marked.";
const question = "What would a lookup do without that mark?";
const updates = '[{"id":"p1","status":"partly","note":"has to be marked"}]';

function setup(t: TestContext, overrides: Partial<ExaminerInput> = {}, limits = { slowMs: 1_500, timeoutMs: 4_000 }) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const queue: (ResponseStreamEvent | Error)[] = [];
  let wake: (() => void) | undefined;
  let signal: AbortSignal | undefined;
  const push = async (...events: (string | ResponseStreamEvent | Error)[]) => {
    for (const event of events) queue.push(typeof event === "string" ? { type: "response.output_text.delta", delta: event } as ResponseStreamEvent : event);
    wake?.();
    await setImmediate();
  };
  const turn = createExaminerTurn({
    ...limits, model: "test", now: () => new Date(0),
    ai: { responses: { async create(_params, options) {
      signal = options.signal;
      return (async function* () {
        for (;;) {
          while (queue.length) { const next = queue.shift()!; if (next instanceof Error) throw next; yield next; }
          await new Promise<void>(resolve => { wake = resolve; });
        }
      })();
    } } },
  });
  const run = turn({ ...input, ...overrides });
  const seen = { targets: [] as (string | undefined)[], speech: [] as string[], replies: [] as ExaminerReply[], updates: [] as (PointUpdate[] | null)[], slow: 0 };
  run.onDecision(({ targetPointId }) => seen.targets.push(targetPointId));
  run.onSpeech(text => seen.speech.push(text));
  run.onReply(reply => seen.replies.push(reply));
  run.onUpdates(found => seen.updates.push(found));
  run.onSlow(() => { seen.slow++; });
  const done = () => push({ type: "response.completed" } as ResponseStreamEvent);
  return { run, push, done, seen, tick: (ms: number) => t.mock.timers.tick(ms), aborted: () => signal?.aborted };
}

test("the clause is spoken first, then the question, before any point update arrives", async t => {
  const { run, push, done, seen } = setup(t);
  run.markCommitted();
  await push(`${decision}\n`);
  assert.deepEqual(seen.targets, [topic.understandingPoints[1].id]);
  await push(`${lead} What`);
  assert.deepEqual(seen.speech, [lead]);
  await push(" would a lookup do without that mark?\n");
  assert.deepEqual(seen.speech, [lead, question]);
  assert.deepEqual(seen.replies, [{ line: `${lead} ${question}` }]);
  assert.deepEqual(seen.updates, []);
  await push(updates);
  await done();
  assert.deepEqual(seen.updates, [[{ id: topic.understandingPoints[0].id, status: "partly", note: "has to be marked" }]]);
});

test("quotation marks around the whole line are not spoken, and the student's quoted words stay", async t => {
  for (const [open, close] of [["“", "”"], ['"', '"'], ["“", ""]]) {
    const { push, done, seen } = setup(t);
    for (const part of [`${decision}\n`, `${open}${lead} What`, ` would a lookup do without that mark?${close}\n`, updates]) await push(part);
    await done();
    assert.deepEqual(seen.speech, [lead, question], open + close);
    assert.deepEqual(seen.replies, [{ line: `${lead} ${question}` }]);
    t.mock.timers.reset();
  }
  const { push, done, seen } = setup(t);
  await push(`${decision}\n“Marked” is what you said. ${question}\n${updates}`);
  await done();
  assert.deepEqual(seen.speech, ["“Marked” is what you said.", question]);
});

test("tokens split anywhere give the same result, and a late listener hears everything", async t => {
  const { run, push, done } = setup(t);
  for (const letter of `${decision}\n${lead} ${question}\n${updates}`) await push(letter);
  await done();
  const speech: string[] = [];
  run.onSpeech(text => speech.push(text));
  assert.deepEqual(speech, [lead, question]);
});

test("slow is reported once, the run keeps waiting, and the total limit fails it", async t => {
  const { run, seen, tick, aborted } = setup(t);
  tick(5_000);
  assert.equal(seen.slow, 0, "limits start when the answer is final");
  run.markCommitted();
  tick(1_499);
  assert.equal(seen.slow, 0);
  tick(1);
  assert.equal(seen.slow, 1);
  tick(2_499);
  assert.deepEqual(seen.replies, []);
  tick(1);
  assert.deepEqual([seen.slow, seen.replies, seen.updates], [1, [{ problem: "timeout" }], [null]]);
  assert.equal(aborted(), true);
});

test("a reply that arrives after the slow signal is still used", async t => {
  const { run, push, seen, tick } = setup(t);
  run.markCommitted();
  tick(2_000);
  await push(`${decision}\n${question}\n${updates}`);
  assert.equal(seen.slow, 1);
  assert.deepEqual(seen.replies, [{ line: question }]);
  tick(10_000);
  assert.equal(seen.updates.length, 1);
});

const failures: [string, string, ExaminerReply, boolean][] = [
  ["an unreadable decision", "sorry, I cannot\n", { problem: "decision" }, false],
  ["a bad question", `${decision}\nTell me more.\n${updates}`, { problem: "question" }, true],
  ["a bad question after a good clause", `${decision}\n${lead} Tell me more.\n${updates}`, { problem: "question", line: lead }, true],
  ["a hint", `${decision}\nDoes emptying it break later searches?\n${updates}`, { problem: "hint" }, true],
  ["a missing line", `${decision}\n${updates}`, { problem: "question" }, true],
];
for (const [name, output, reply, hasUpdates] of failures) {
  test(`${name} fails on its own with its own code`, async t => {
    const { run, push, done, seen } = setup(t);
    run.markCommitted();
    await push(output);
    await done();
    assert.deepEqual(seen.replies, [reply]);
    assert.equal(seen.updates.length, 1);
    assert.equal(seen.updates[0] !== null, hasUpdates);
    assert.equal(seen.targets.length, name === "an unreadable decision" ? 0 : 1);
  });
}

test("unreadable updates leave the question alone", async t => {
  for (const bad of ["not json", '[{"id":"p1","status":"great"}]', ""]) {
    await t.test(JSON.stringify(bad), async t => {
      const { run, push, done, seen } = setup(t);
      run.markCommitted();
      await push(`${decision}\n${question}\n${bad}`);
      await done();
      assert.deepEqual([seen.replies, seen.updates], [[{ line: question }], [null]]);
    });
  }
});

test("a provider error before the question fails the reply, and after it only loses the updates", async t => {
  await t.test("before", async t => {
    const { push, seen } = setup(t);
    await push(new Error("down"));
    assert.deepEqual([seen.replies, seen.updates], [[{ problem: "provider" }], [null]]);
  });
  await t.test("after", async t => {
    const { push, seen } = setup(t);
    await push(`${decision}\n${question}\n`, new Error("down"));
    assert.deepEqual([seen.replies, seen.updates], [[{ line: question }], [null]]);
  });
});

test("nothing is spoken when the topic is finished or no follow-up is allowed", async t => {
  await t.test("next topic", async t => {
    const { push, done, seen } = setup(t);
    await push(`${decision.replace("target_gap", "next_topic").replace("p2", "")}\n\n${updates}`);
    await done();
    assert.deepEqual([seen.speech, seen.replies, seen.updates[0]?.length], [[], [{}], 1]);
  });
  await t.test("no follow-up allowed", async t => {
    const { push, done, seen } = setup(t, { mayFollowUp: false });
    await push(`${decision}\n${question}\n${updates}`);
    await done();
    assert.deepEqual([seen.speech, seen.replies, seen.updates[0]?.length], [[], [{}], 1]);
  });
});

test("a student who did not understand is only reported, because another call rewords the question", async t => {
  const { push, done, seen } = setup(t);
  await push(`${decision.replace('"answer"', '"clarify_request"')}\nWhat job does a tombstone do in the table?\n[]`);
  await done();
  assert.deepEqual([seen.speech, seen.replies, seen.updates], [[], [{}], [[]]]);
});

test("a cancelled run says nothing more", async t => {
  const { run, push, seen, tick, aborted } = setup(t);
  run.markCommitted();
  run.cancel();
  await push(`${decision}\n${question}\n${updates}`);
  tick(5_000);
  assert.deepEqual([seen.targets, seen.speech, seen.replies, seen.updates, seen.slow], [[], [], [], [], 0]);
  assert.equal(aborted(), true);
});

