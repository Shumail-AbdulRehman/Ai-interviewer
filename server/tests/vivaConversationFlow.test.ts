import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import { topicOrder } from "../src/viva/live/variety.js";
import { answerText, base, followUp, guide, opener, point, pointId, setup, stored } from "./vivaSessionHarness.js";

type Live = ReturnType<typeof setup>;
const settle = async () => { for (let turn = 0; turn < 6; turn++) await setImmediate(); };
const confused = { intent: "clarify_request", verdict: "no_answer" } as const;
const heard = (h: Live) => h.speech.filter(stream => stream.chunks.length && !stream.cancelled()).map(stream => stream.chunks.join(" "));
const actions = (h: Live) => h.frames.flatMap(frame => frame.type === "state" && frame.action ? [frame.action] : []);
const easyWords = ["When a key is gone, what stays in its slot?", "Think of a shop shelf with a gap. What do you leave in the table?", "Let's take small parts. Which slot changes first?"];

test("a student who does not understand, in any words, gets three easier wordings and then another topic", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  const said = ["Can you rephrase that?", "yaar yeh sawal mere sar ke upar se guzar gaya", "still lost, what does it want from me"];
  for (const [index, text] of said.entries()) {
    const runs = h.runs.length;
    await h.answer(text);
    // Known words need no model. Anything else is judged by meaning.
    if (index === 0) assert.equal(h.runs.length, runs);
    else h.runs.at(-1)!.decide(confused);
    await settle();
    assert.equal(h.audio.at(-1), `simpler_${index + 1}`);
    const { input, say } = h.simpler[index];
    assert.deepEqual([input.step, input.wordings, input.latestAnswer], [index + 1, [guide.topics[0].openerEnglish, ...easyWords.slice(0, index)], text]);
    await say({ text: easyWords[index] });
    await settle();
    assert.equal(h.frames.findLast(frame => frame.type === "question")?.text, easyWords[index]);
  }
  assert.deepEqual(heard(h), easyWords);
  assert.deepEqual(h.questions().map(row => row.timing?.simplified), [undefined, 1, 2, 3]);
  assert.deepEqual(h.answers().map(row => [row.timing.intent, row.timing.pointUpdates, row.liveVerdict]), Array(3).fill(["clarify_request", undefined, null]));
  assert.equal(actions(h).filter(action => action === "rephrase").length, 3);

  await h.answer("no, I really cannot follow");
  h.runs.at(-1)!.decide(confused);
  await settle();
  assert.deepEqual(h.audio.slice(-2), ["move_on_1", opener(1)]);
  assert.equal(h.simpler.length, 3);
  assert.equal(h.answers().at(-1)?.timing.topicEnd, "stuck");
});

test("the answer after an easier wording is judged like any other answer", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  await h.answer("Can you rephrase that?");
  await settle();
  await h.simpler[0].say({ text: easyWords[0] });
  await settle();
  const run = await h.answer(answerText);
  assert.deepEqual([run.input.currentQuestion, run.input.mayFollowUp, run.input.lastChance], [easyWords[0], true, false]);
  run.say(followUp);
  await settle();
  assert.equal(h.questions().at(-1)?.content, followUp);
});

test("when the rewording fails, a prepared question about the same point is used, or the question is repeated", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  await h.answer("Can you rephrase that?");
  await settle();
  await h.simpler[0].say({ problem: "timeout" });
  await settle();
  assert.deepEqual(h.audio.slice(-2), ["simpler_1", opener(0)]);
  assert.deepEqual([h.answers()[0].timing.replyFailure, h.answers()[0].timing.fallbackUsed], ["timeout", true]);

  (await h.answer(answerText)).say(followUp, { targetPointId: pointId(0, 1) });
  await settle();
  await h.answer("Can you rephrase that?");
  await settle();
  await h.simpler[1].say({ problem: "question" });
  await settle();
  assert.deepEqual(h.audio.slice(-2), ["simpler_2", point(0, 1)]);
  assert.deepEqual(h.questions().at(-1)?.timing, { targetPointId: pointId(0, 1), source: "repeat", simplified: 1 });
});

test("when the voice fails, the question is asked again and the interview goes on", async t => {
  const h = setup({ holdSpeech: true });
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  await h.answer("Can you rephrase that?");
  await settle();
  h.speech.at(-1)!.fail();
  await h.simpler[0].say({ text: easyWords[0] });
  await settle();
  assert.equal(h.audio.at(-1), opener(0));
  assert.equal(h.isListening(), true);
  assert.equal(h.answers().length, 1);
});

test("a connection lost between the short line and the easier wording keeps the request and starts no new question", async () => {
  const h = setup();
  await h.startAndListen();
  await h.answer("what on earth does it want to know");
  h.runs.at(-1)!.decide(confused);
  await settle();
  await h.session.disconnect();
  await h.simpler[0].say({ text: easyWords[0] });
  await settle();
  assert.deepEqual(h.writes.map(row => row.kind), ["OPENING", "QUESTION", "ANSWER"]);
  assert.equal(h.answers()[0].timing.intent, "clarify_request");
  assert.deepEqual(heard(h), []);
});

test("after a reconnect the latest wording is asked again, and the next request is the next step", async t => {
  const h = setup();
  await h.startAndListen();
  await h.answer("Can you rephrase that?");
  await settle();
  await h.simpler[0].say({ text: easyWords[0] });
  await settle();
  await h.session.disconnect();

  const back = setup({ offset: 60_000, messages: stored(h.writes) });
  t.after(() => back.session.disconnect());
  await back.startAndListen();
  assert.equal(back.frames.findLast(frame => frame.type === "question")?.text, easyWords[0]);
  assert.deepEqual(heard(back), [easyWords[0]]);
  await back.answer("Can you rephrase that?");
  await settle();
  assert.deepEqual([back.simpler[0].input.step, back.simpler[0].input.wordings], [2, [guide.topics[0].openerEnglish, easyWords[0]]]);
});

test("students get their own topic order, and a reconnect keeps it", async t => {
  const context = (seed: string) => ({ context: { variety: { seed, round: 0 } } });
  const orders = new Set<string>();
  for (let student = 0; student < 12; student++) {
    const h = setup(context(`student-${student}`));
    await h.startAndListen();
    const [first] = topicOrder(guide, { seed: `student-${student}`, round: 0 });
    assert.equal(h.questions()[0].topicId, first);
    orders.add(first);
    await h.session.disconnect();
  }
  assert.ok(orders.size >= 3);

  const h = setup(context("student-1"));
  await h.startAndListen();
  const run = await h.answer(answerText);
  run.say(followUp);
  await settle();
  await h.session.disconnect();
  const back = setup({ ...context("student-1"), offset: 60_000, messages: stored(h.writes) });
  t.after(() => back.session.disconnect());
  await back.startAndListen();
  const again = await back.answer(answerText);
  assert.equal(again.input.scene, run.input.scene);
  assert.notEqual(again.input.angle, run.input.angle);
  assert.deepEqual(again.input.recentLines, [guide.topics.find(topic => topic.id === h.questions()[0].topicId)!.openerEnglish, followUp]);
});

const firstQuestion = { sequence: 2, role: "ASSISTANT" as const, kind: "QUESTION", content: guide.topics[0].openerEnglish!, topicId: guide.topics[0].id, move: "opening", liveVerdict: null, createdAt: new Date(base) };

test("the interview goes on up to 15 minutes while core topics are open, and the browser hears the new end", async () => {
  const h = setup({ offset: 10_000, messages: [firstQuestion] });
  await h.startAndListen();
  const ready = h.frames.find(frame => frame.type === "ready");
  assert(ready?.type === "ready");
  const { startSec, softCloseSec } = ready.closingNotice;
  assert(softCloseSec < 900);
  h.session.control("think_time");
  await settle();
  await h.clock.tick(5_000);
  h.speak("I am still thinking about the slot", 0.05);
  h.clock.skip((startSec - 16) * 1_000);
  h.speak("I am still thinking about the slot that", 0.05);
  await h.clock.tick(1_000);
  const moved = h.frames.filter(frame => frame.type === "topic.progress");
  assert.deepEqual(moved, [{ type: "topic.progress", topicIndex: 1, closingNotice: { startSec: 840, softCloseSec: 900 } }]);
  await h.clock.tick(5_000);
  h.runs.at(-1)!.say(followUp);
  await settle();
  await h.clock.tick((softCloseSec - startSec) * 1_000);
  await settle();
  assert.deepEqual(h.completions, []);
  assert(h.answers().some(row => row.timing.extended));
  assert.equal(h.audio.filter(key => key.startsWith("one_minute")).length, 0);
  await h.clock.tick(900_000);
  await settle();
  assert.equal(h.audio.at(-1), "closing");
  assert.equal(h.completions.length, 1);
});

test("a reconnect in the extra minutes keeps the longer plan", async t => {
  const h = setup({ offset: 700_000, messages: [firstQuestion] });
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  const ready = h.frames.find(frame => frame.type === "ready");
  assert(ready?.type === "ready");
  assert.deepEqual(ready.closingNotice, { startSec: 840, softCloseSec: 900 });
});

test("the browser hears how fast to play, and an ordinary interview has no other new messages", async t => {
  const h = setup({ overrides: { speechRate: 0.9 } });
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  assert(h.frames[0].type === "ready" && h.frames[0].speechRate === 0.9);
  (await h.answer(answerText)).say(followUp);
  await settle();
  assert.deepEqual(h.frames.filter(frame => frame.type !== "audio.start" && frame.type !== "audio.end").map(frame => frame.type === "state" ? frame.value : frame.type), [
    "ready", "examiner", "question", "listening", "caption", "thinking", "caption", "examiner", "question", "question", "listening",
  ]);
  const plain = setup();
  t.after(() => plain.session.disconnect());
  await plain.startAndListen();
  assert(plain.frames[0].type === "ready" && !("speechRate" in plain.frames[0]));
});
