import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import type { StoredSessionMessage } from "../src/viva/live/session.js";
import { base, guide, setup, stored } from "./vivaSessionHarness.js";

const drop = (fromSec: number, toSec: number) => ({ from: base + fromSec * 1_000, to: base + toSec * 1_000 });
const settle = async () => { for (let turn = 0; turn < 6; turn++) await setImmediate(); };
type Setup = ReturnType<typeof setup>;
function ready(h: Setup) {
  const frame = h.frames.find(sent => sent.type === "ready");
  assert(frame?.type === "ready");
  return frame;
}
const question = (h: Setup) => h.frames.findLast(sent => sent.type === "question");

/** One answered question and one that is still open, asked 40 seconds into the interview. */
async function firstMinute() {
  const h = setup();
  await h.startAndListen();
  (await h.answer("I would put a marker in the slot.")).say("Why does the marker help?");
  await settle();
  await h.session.disconnect();
  return stored(h.writes, new Date(base + 40_000));
}

test("after four minutes offline the same question goes on with the same time", async t => {
  const messages = await firstMinute();
  const kept = setup({ offset: 60_000, messages });
  const back = setup({ offset: 300_000, messages, context: { disconnections: [drop(60, 300)] } });
  t.after(() => Promise.all([kept.session.disconnect(), back.session.disconnect()]));
  await kept.startAndListen();
  await back.startAndListen();
  assert.equal(ready(back).elapsedSec, 60);
  assert.deepEqual({ ...ready(back), offline: null }, { ...ready(kept), offline: null });
  assert.deepEqual(ready(back).offline, { returnWithinSec: 60, returnsLeft: 2 });
  assert.deepEqual(question(back), question(kept));
  const answers = await Promise.all([kept, back].map(h => h.answer("It tells the search to go on.")));
  assert.deepEqual(answers[1].input, answers[0].input);
});

test("the closing time moves by the offline time, also after two drops", async () => {
  // Without core topics there is nothing important left to ask, so it ends on time.
  const smaller = { topics: guide.topics.slice(0, 2).map(topic => ({ ...topic, kind: "extra" as const })) };
  const softCloseSec = ready(await (async () => {
    const h = setup({ context: { guide: smaller } });
    await h.startAndListen();
    await h.session.disconnect();
    return h;
  })()).closingNotice.softCloseSec;
  const messages: StoredSessionMessage[] = [{
    sequence: 1, role: "ASSISTANT", kind: "QUESTION", content: smaller.topics[0].openerEnglish, topicId: smaller.topics[0].id,
    move: "opening", liveVerdict: null, createdAt: new Date(base),
  }];
  const disconnections = [drop(10, 70), drop(100, 220)];
  const h = setup({ offset: (180 + softCloseSec - 1) * 1_000, messages, context: { guide: smaller, disconnections } });
  await h.startAndListen();
  assert.equal(ready(h).elapsedSec, softCloseSec - 1);
  assert(!h.audio.includes("closing"));
  await h.clock.tick(1_000);
  await settle();
  assert.equal(h.audio.at(-1), "closing");
  assert.deepEqual(h.completions, ["completed"]);
});

test("a student who leaves while the examiner says goodbye has finished the interview", async () => {
  const smaller = { topics: guide.topics.slice(0, 1) };
  const h = setup({ automaticPlayback: false, offset: 10_000, context: { guide: smaller } });
  await h.startAndListen();
  await h.clock.tick(900_000);
  await settle();
  assert.equal(h.frames.findLast(sent => sent.type === "state")?.value, "closing");
  assert.deepEqual(h.completions, []);
  await h.session.disconnect();
  assert.equal(h.completions.length, 1);
  assert.notEqual(h.completions[0], "technical_failure");
  assert.deepEqual(h.releases, []);
  assert.equal(h.writes.at(-1)?.kind, "CLOSING");
});

test("an ending that could not be saved is not a disconnection", async () => {
  const h = setup({ overrides: { async complete() { throw new Error("database away"); } } });
  await h.startAndListen();
  h.session.leave();
  await settle();
  assert.deepEqual(h.releases, [null]);
});
