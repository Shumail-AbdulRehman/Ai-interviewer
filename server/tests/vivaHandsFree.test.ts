import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import { answerText, easier, frame, guide, pointId, setup } from "./vivaSessionHarness.js";

test("with room noise after speech, the answer ends by itself within four seconds", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  for (let at = 0; at < 2_000; at += 20) { h.session.binary(frame(0.012)); await h.clock.tick(20); }
  h.speak("The search stops there", 0.1);
  const spokenAt = h.clock.now().getTime();
  for (let at = 0; at < 4_000 && !h.runs[0]?.committed(); at += 20) { h.session.binary(frame(0.012)); await h.clock.tick(20); }
  assert.equal(h.runs[0]?.committed(), true);
  assert.ok(h.clock.now().getTime() - spokenAt <= 4_000);
  h.runs[0].moveOn();
  await setImmediate();
  assert.equal(h.answers()[0].timing.endedBy, "unfinished");
  assert.equal(h.answers()[0].timing.waitMs, 2_500);
});

test("a two-second pause in the middle of a thought stays one answer", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  h.speak("The slot cannot be empty because", 0.1);
  await h.clock.tick(2_000);
  assert.equal(h.runs.length, 0);
  h.speak("The slot cannot be empty because the search would stop.", 0.95);
  await h.clock.tick(600);
  assert.equal(h.runs.length, 1);
  h.runs[0].moveOn();
  await setImmediate();
  assert.deepEqual(h.answers().map(row => row.content), ["The slot cannot be empty because the search would stop."]);
});

test("words after the answer seemed finished cancel the pending reply, and nothing is stored twice", async t => {
  const h = setup({ holdSpeech: true });
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  const first = await h.answer("The search stops.");
  first.decide({ targetPointId: pointId(0, 1) });
  first.speak("What happens to the next key?");
  await setImmediate();
  assert.equal(h.writes.length, 2); // Greeting and opener only: no sound has been heard yet.
  h.speak("The search stops. But only at a truly empty slot.");
  await setImmediate();
  assert.equal(first.cancelled(), true);
  assert.equal(h.speech[0].cancelled(), true);
  assert(h.isListening());
  await h.clock.tick(600);
  assert.equal(h.runs.at(-1)!.input.latestAnswer, "The search stops. But only at a truly empty slot.");
  h.runs.at(-1)!.moveOn();
  await setImmediate();
  assert.deepEqual(h.answers().map(row => row.content), ["The search stops. But only at a truly empty slot."]);
  assert(!h.frames.some(sent => sent.type === "question" && sent.text.includes("next key")));
});

test("a whole interview uses one transcription connection", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  for (let index = 0; h.completions.length === 0; index++) {
    assert.ok(index < 40, "the interview never ended");
    const run = await h.answer(`This is answer number ${index}.`);
    run.moveOn(run.input.topic.understandingPoints.map(({ id }) => ({ id, status: "met" as const })), { verdict: "understood_with_reason" });
    await setImmediate();
    await setImmediate();
  }
  assert.deepEqual(h.completions, ["completed"]);
  assert.equal(h.stt.length, 1);
  assert.equal(h.stt[0].commits, guide.topics.length);
  assert.deepEqual(h.answers().map(row => row.content), guide.topics.map((_, index) => `This is answer number ${index}.`));
  assert(h.answers().every(row => row.timing.endedBy === "finished" && row.timing.topicEnd === "covered"));
});

test("silence brings one gentle prompt, then counts as not knowing", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  await h.clock.tick(10_000);
  assert.equal(h.audio.at(-1), "gentle_prompt_1");
  assert(h.isListening());
  await h.clock.tick(14_999);
  assert.equal(h.writes.length, 2);
  await h.clock.tick(1);
  assert.deepEqual(h.audio.slice(-2), ["reassurance_1", easier(0)]);
  const [row] = h.answers();
  assert.deepEqual([row.content, row.timing.intent, row.timing.endedBy], ["", "dont_know", "silence"]);
  assert.equal(h.runs.length, 0);
});

test("a click or a breath is not an answer", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  h.speak("Mm-hmm.", 0.9);
  await h.clock.tick(5_000);
  assert(h.isListening());
  assert.equal(h.answers().length, 0);
});

const drop = async (h: ReturnType<typeof setup>, reason = "socket_close_1006") => {
  h.stt.at(-1)!.callbacks.onError(Object.assign(new Error("gone"), { reason }));
  await setImmediate();
};

test("a short connection fault does not end the interview", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  h.session.binary(frame(0.2));
  await drop(h);
  await drop(h);
  await h.clock.tick(500);
  assert.equal(h.stt.length, 3);
  assert.equal(h.stt[2].frames.length, 1);
  assert(h.isListening());
  assert.deepEqual(h.completions, []);
});

test("the interview stops with an error when listening stays down or has no credits", async () => {
  for (const [reason, drops, code] of [["socket_close_1006", 5, "LISTENING_UNAVAILABLE"], ["provider_quota_exceeded", 1, "LISTENING_OUT_OF_CREDITS"]] as const) {
    const h = setup();
    await h.startAndListen();
    h.session.binary(frame(0.2));
    for (let count = 0; count < drops; count++) { await drop(h, reason); await h.clock.tick(3_000); }
    await setImmediate();
    const error = h.frames.find(entry => entry.type === "error");
    assert.deepEqual([error?.type === "error" && error.code, h.completions], [code, ["technical_failure"]], reason);
  }
});

test("one lost answer is asked again, and a second one stops the interview", async () => {
  const h = setup();
  // The service stays connected but never replies.
  await h.startAndListen();
  for (const count of [1, 2]) {
    h.stt.at(-1)!.callbacks.onCommitted = () => {};
    for (let at = 0; at < 7_000; at += 100) { h.session.binary(frame(0.2)); h.session.binary(frame(0.001)); await h.clock.tick(100); }
    await h.clock.tick(4_000);
    await setImmediate();
    if (count === 1) assert.deepEqual([h.audio.at(-1), h.answers()[0].timing.intent, h.completions], ["ask_again_1", "unclear", []]);
  }
  assert.deepEqual(h.completions, ["technical_failure"]);
});

test("\"I need a moment\" keeps the words already spoken and gives more time", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  h.speak("The slot is marked as deleted", 0.1);
  h.session.control("think_time");
  await setImmediate();
  assert.equal(h.audio.at(-1), "take_your_time");
  assert(h.isListening());
  await h.clock.tick(30_000);
  assert.equal(h.runs.length, 0);
  h.speak("The slot is marked as deleted so the search goes on.", 0.95);
  await h.clock.tick(600);
  assert.equal(h.runs[0].input.latestAnswer, "The slot is marked as deleted so the search goes on.");
  h.runs[0].moveOn();
  await setImmediate();
  assert.deepEqual(h.answers().map(row => [row.content, row.timing.intent, row.timing.endedBy]), [
    ["", "think_time", "control"], ["The slot is marked as deleted so the search goes on.", undefined, "finished"],
  ]);
});

test("captions show readable text while the stored answer keeps the original", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  const run = await h.answer("मुझे लगता है search रुक जाएगी।");
  const captions = h.frames.flatMap(sent => sent.type === "caption" ? [sent.text] : []);
  assert(captions.length > 0 && captions.every(text => !/\p{Script=Devanagari}/u.test(text)));
  assert(!/\p{Script=Devanagari}/u.test(run.input.latestAnswer));
  run.moveOn();
  await setImmediate();
  assert.equal(h.answers()[0].content, "मुझे लगता है search रुक जाएगी।");
});

test("the old button still ends an answer at once, using the final transcript", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  h.speak("I would make the", 0.1);
  h.final.text = answerText;
  h.session.answerDone();
  h.session.answerDone();
  await setImmediate();
  assert.equal(h.stt[0].commits, 1);
  assert.equal(h.runs.length, 1);
  assert.equal(h.runs[0].input.latestAnswer, answerText);
  h.runs[0].moveOn();
  await setImmediate();
  assert.equal(h.answers()[0].timing.endedBy, "manual");
});
