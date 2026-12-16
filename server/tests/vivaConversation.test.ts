import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import type { ReplyFailure } from "../src/viva/contracts/coverage.js";
import type { TopicGuide } from "../src/viva/contracts/topicGuide.js";
import { easier, followUp, guide, opener, point, pointId, setup, stored } from "./vivaSessionHarness.js";

const shortGuide: TopicGuide = { topics: guide.topics.filter(topic => topic.kind === "core").slice(0, 3) };
const questionText = (topic: number, index = 0) => guide.topics[topic].understandingPoints[index].followUpEnglish!;

test("a full interview digs into half answers, tests a wrong claim and returns to the weak topic before closing", async () => {
  const h = setup({ context: { guide: shortGuide } });
  await h.startAndListen();

  // Topic 1: half an answer gets a follow-up on the missing point, which is then explained.
  let run = await h.answer("I would put a marker in the slot.");
  assert.deepEqual(run.input.targets, [0, 1, 2].map(index => pointId(0, index)));
  run.say("You said you'd put a marker there. What goes wrong without it?", { targetPointId: pointId(0, 0), gap: "why an empty slot breaks the search" },
    [{ id: pointId(0, 1), status: "partly", note: "put a marker" }]);
  await setImmediate();
  await setImmediate();
  run = await h.answer("The search would stop too early and miss the next key.");
  assert.equal(run.input.points[pointId(0, 1)].status, "partly");
  assert.deepEqual(run.input.exchanges, [{ question: guide.topics[0].openerEnglish, answer: "I would put a marker in the slot." }]);
  assert.equal(run.input.currentQuestion, "You said you'd put a marker there. What goes wrong without it?");
  run.moveOn(guide.topics[0].understandingPoints.map(({ id }) => ({ id, status: "met" as const })), { verdict: "understood_with_reason" });
  await setImmediate();
  await setImmediate();
  assert.deepEqual(h.audio.slice(-2), ["transition_1", opener(1)]);

  // Topic 2: a wrong claim is tested with a case, then stays unclear until the questions run out.
  run = await h.answer("Every key keeps its old index after resizing.");
  assert.match(run.input.earlierTopics[0] ?? "", /^Deletion with tombstones: /u);
  run.say("So a key keeps its index. Where would a lookup for hash 13 start with 16 slots?", { verdict: "wrong", move: "test_claim", targetPointId: pointId(1, 2) },
    [{ id: pointId(1, 2), status: "contradicted", note: "keeps its old index" }]);
  await setImmediate();
  await setImmediate();
  for (let turns = 0; h.audio.at(-1) !== opener(2); turns++) {
    assert.ok(turns < 6, "the topic never ended");
    run = await h.answer(`I think it stays the same, reason ${turns}.`);
    run.moveOn([]);
    await setImmediate();
    await setImmediate();
  }
  assert.ok(["plateau", "limit"].includes(h.answers().at(-1)!.timing.topicEnd!));

  // Topic 3 is covered, so there is time to return to the weak point of topic 2.
  run = await h.answer("Chaining keeps a list in each bucket and probing looks for another slot.");
  run.moveOn(guide.topics[2].understandingPoints.map(({ id }) => ({ id, status: "met" as const })));
  await setImmediate();
  await setImmediate();
  const visited = h.questions().at(-1)!;
  assert.equal(visited.topicId, guide.topics[1].id);
  assert.deepEqual(h.audio.slice(-2), ["revisit_1", point(1, 2)]);
  assert.deepEqual(visited.timing, { targetPointId: pointId(1, 2), revisit: true, source: "prepared" });
  run = await h.answer("It has to move, because the index uses the new size.");
  assert.equal(run.input.revisiting, true);
  run.moveOn([{ id: pointId(1, 2), status: "met" }]);
  await setImmediate();
  await setImmediate();
  assert.deepEqual(h.completions, ["completed"]);
  assert.equal(h.audio.at(-1), "closing");
  for (const sent of h.frames) assert(!/verdict|contradicted|targetPointId|plateau/.test(JSON.stringify(sent)));
});

const failures: ReplyFailure[] = ["timeout", "provider", "decision", "question", "hint"];
for (const failure of failures) {
  test(`a "${failure}" failure asks the prepared follow-up and stays on the topic`, async t => {
    const h = setup();
    t.after(() => h.session.disconnect());
    await h.startAndListen();
    const run = await h.answer("I would put a marker in the slot.");
    if (failure === "question" || failure === "hint") {
      run.decide({ targetPointId: pointId(0, 1) });
      run.finish({ problem: failure });
      run.updates([]);
    } else run.fail(failure);
    await setImmediate();
    const target = failure === "question" || failure === "hint" ? 1 : 0;
    assert.equal(h.audio.at(-1), point(0, target));
    assert.deepEqual(h.speech.flatMap(stream => stream.chunks), []);
    assert.deepEqual(h.questions().at(-1), {
      sequence: 4, role: "ASSISTANT", kind: "QUESTION", content: questionText(0, target), topicId: guide.topics[0].id,
      move: "target_gap", liveVerdict: null, timing: { targetPointId: pointId(0, target), source: "prepared" },
    });
    const { timing } = h.answers()[0];
    assert.deepEqual([timing.replyFailure, timing.topicEnd, timing.fallbackUsed], [failure, undefined, true]);
    assert.equal(JSON.parse(h.logs[0]).replyFailure, failure);
  });
}

test("the failure order is the point's follow-up, the easier question, then the same question again", async t => {
  for (const [missingClips, expected, source] of [
    [[], point(0), "prepared"],
    [[point(0)], easier(0), "easier"],
    [[point(0), easier(0)], opener(0), "prepared"],
  ] as const) {
    const h = setup({ missingClips: [...missingClips] });
    t.after(() => h.session.disconnect());
    await h.startAndListen();
    (await h.answer("I would put a marker in the slot.")).fail("timeout");
    await setImmediate();
    assert.equal(h.audio.at(-1), expected);
    assert.deepEqual(h.questions().at(-1)!.timing, { targetPointId: pointId(0), source });
  }
});

test("two unusable replies in a row end the topic as a fault, and a good reply in between resets the count", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  (await h.answer("I would put a marker in the slot.")).fail("timeout");
  await setImmediate();
  (await h.answer("Because the search would stop early.")).say(followUp);
  await setImmediate();
  await setImmediate();
  (await h.answer("It would look at the next slot.")).fail("provider");
  await setImmediate();
  assert.equal(h.answers().at(-1)!.timing.topicEnd, undefined);
  (await h.answer("Then it finds the key.")).fail("timeout");
  await setImmediate();
  assert.equal(h.answers().at(-1)!.timing.topicEnd, "fault");
  assert.equal(h.audio.at(-1), opener(1));
});

test("after a rejected question the accepted opening clause is kept, followed by the prepared question", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  const run = await h.answer("I would put a marker in the slot.");
  run.decide({ targetPointId: pointId(0, 1) });
  run.speak("You said you'd put a marker there.");
  run.finish({ line: "You said you'd put a marker there.", problem: "hint" });
  run.updates([]);
  await setImmediate();
  assert.deepEqual(h.audio.slice(-2), ["stream", point(0, 1)]);
  assert.equal(h.questions().at(-1)!.content, `You said you'd put a marker there. ${questionText(0, 1)}`);
  assert(h.isListening());
});

test("an early start confirmed by the end of the answer is heard within 300 ms", async t => {
  const h = setup({ automaticPlayback: false });
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  h.speak("I would put a marker in the slot.", 0.9);
  await h.clock.tick(450);
  assert.equal(h.runs.length, 1, "the reply did not start in the pause");
  h.runs[0].decide({ targetPointId: pointId(0) });
  h.runs[0].speak("You said the slot is empty.");
  assert.equal(h.audio.at(-1), opener(0), "nothing may be heard before the answer ends");
  await h.clock.tick(150);
  const endedAt = h.clock.now().getTime();
  h.runs[0].speak("What would the search do next?");
  h.runs[0].finish({ line: followUp });
  h.runs[0].updates([]);
  await setImmediate();
  assert.equal(h.runs.length, 1);
  assert.equal(h.audio.at(-1), "stream");
  await h.played();
  await setImmediate();
  const { timing } = h.answers()[0];
  assert.equal(timing.speculative, true);
  assert.equal(timing.committedAt, endedAt);
  assert.ok(timing.firstAudioSentAt! - timing.committedAt <= 300);
});

test("a slow reply is covered by one holding line, then follows as one spoken line", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  const run = await h.answer("I would put a marker in the slot.");
  run.slow();
  await setImmediate();
  assert.equal(h.audio.at(-1), "holding_1");
  assert(!h.isListening());
  run.say(followUp);
  await setImmediate();
  await setImmediate();
  assert.deepEqual(h.audio.slice(-3), ["holding_1", "stream", "stream"]);
  assert(!h.audio.some(key => key.startsWith("ack_")));
  assert.equal(h.questions().at(-1)!.content, followUp);
  assert(h.isListening());
});

test("the next answer is judged only after the previous point updates have arrived", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  const first = await h.answer("I would put a marker in the slot.");
  first.decide({ targetPointId: pointId(0, 1) });
  first.speak("You said the slot is empty.");
  first.speak("What would the search do next?");
  first.finish({ line: followUp });
  await setImmediate();
  await setImmediate();
  await h.answer("It would go on to the next slot.");
  assert.equal(h.runs.length, 1);
  first.updates([{ id: pointId(0, 0), status: "met", note: "put a marker" }]);
  await setImmediate();
  assert.equal(h.runs.length, 2);
  assert.equal(h.runs[1].input.points[pointId(0, 0)].status, "met");
  assert.deepEqual(h.answers()[0].timing.pointUpdates, [{ id: pointId(0, 0), status: "met", note: "put a marker" }]);
  assert(!h.logs.some(line => line.includes("put a marker")));
});

test("the examiner stays on a topic with open points even when the model wants to move on", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  (await h.answer("I would put a marker in the slot.")).moveOn([{ id: pointId(0, 0), status: "partly" }]);
  await setImmediate();
  assert.equal(h.audio.at(-1), point(0, 0));
  assert.equal(h.answers()[0].timing.topicEnd, undefined);
  assert.equal(h.answers()[0].move, "target_gap");
});

test("after a reconnect the examiner goes on with the same point and the same record", async t => {
  const h = setup();
  await h.startAndListen();
  (await h.answer("I would put a marker in the slot.")).say(followUp, { targetPointId: pointId(0, 1) }, [{ id: pointId(0, 0), status: "partly", note: "put a marker" }]);
  await setImmediate();
  await setImmediate();
  await h.session.disconnect();
  assert.equal(h.answers().length, 1);

  const resumed = setup({ offset: 30_000, messages: stored(h.writes) });
  t.after(() => resumed.session.disconnect());
  await resumed.startAndListen();
  assert.deepEqual(resumed.speech[0].chunks, [followUp]);
  const run = await resumed.answer("It goes on to the next slot.");
  assert.deepEqual(run.input.points, {
    [pointId(0, 0)]: { status: "partly", note: "put a marker", asked: 0 },
    [pointId(0, 1)]: { status: "none", note: "", asked: 1 },
    [pointId(0, 2)]: { status: "none", note: "", asked: 0 },
  });
  assert.equal(run.input.exchanges.length, 1);
  run.moveOn([]);
  await setImmediate();
  assert.deepEqual(resumed.questions()[0].timing, { targetPointId: pointId(0, 0), source: "prepared" });
});

test("an answer that was saved just before the connection was lost is followed up, not asked again", async t => {
  const h = setup();
  await h.startAndListen();
  await h.answer("I would put a marker in the slot.");
  await h.session.disconnect();
  const [row] = h.answers();
  assert.deepEqual([row.content, row.liveVerdict, row.timing.replyFailure], ["I would put a marker in the slot.", null, "cancelled"]);
  const resumed = setup({ offset: 30_000, messages: stored(h.writes) });
  t.after(() => resumed.session.disconnect());
  await resumed.startAndListen();
  assert.equal(resumed.audio.at(-1), point(0, 0));
});

test("a reply that was spoken into the pause is complete before the answer ends, and is played whole", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  h.speak("I would put a marker in the slot.", 0.9);
  await h.clock.tick(450);
  h.runs[0].say(followUp, { targetPointId: pointId(0) });
  await setImmediate();
  assert.equal(h.speech.length, 1, "the voice did not start in the pause");
  assert(!h.audio.includes("stream"), "nothing may be heard before the answer ends");
  await h.clock.tick(150);
  await setImmediate();
  assert.equal(h.audio.at(-1), "stream");
  assert.deepEqual([h.questions().at(-1)!.content, h.questions().at(-1)!.timing?.source], [followUp, "live"]);
  assert.equal(h.answers()[0].timing.fallbackUsed, false);
  assert(h.frames.every(sent => sent.type !== "question" || sent.text), "an empty question reached the screen");
});

test("speech prepared in a pause is thrown away when the student goes on", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  h.speak("I would put a marker in the slot.", 0.5);
  await h.clock.tick(450);
  h.runs[0].say(followUp, { targetPointId: pointId(0) });
  await setImmediate();
  h.speak("I would put a marker in the slot. That keeps every later search going.", 0.5);
  await h.clock.tick(450);
  assert.equal(h.speech[0].cancelled(), true);
  assert(!h.audio.includes("stream"));
});
