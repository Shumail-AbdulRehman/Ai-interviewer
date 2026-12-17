import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { liveGuidance } from "../src/lib/liveViewModel.ts";
import { createVivaControls, initialVivaSession, vivaSessionFlags, vivaSessionReducer, type VivaSessionEvent } from "../src/lib/vivaSessionReducer.ts";

const ready: VivaSessionEvent = { type: "ready", resumed: false, elapsedSec: 0, topicIndex: 1, topicCount: 3 };
const state = (value: "examiner" | "listening" | "thinking", action?: "grant_time"): VivaSessionEvent => ({ type: "state", value, ...(action && { action }) });
const reduce = (...events: VivaSessionEvent[]) => events.reduce(vivaSessionReducer, initialVivaSession);
const words = (...events: VivaSessionEvent[]) => {
  const session = reduce(ready, ...events);
  const { examinerDetail, yourDetail, placeholder } = liveGuidance({ ...session, ...vivaSessionFlags(session) });
  return { examinerDetail, yourDetail, placeholder };
};
const caption: VivaSessionEvent = { type: "caption", text: "The search stops", final: false };

test("the microphone stays on from your turn until the examiner's first sound", () => {
  const open = (...events: VivaSessionEvent[]) => vivaSessionFlags(reduce(ready, ...events)).micOpen;
  assert.equal(open(), false);
  assert.equal(open(state("examiner")), false);
  assert.equal(open(state("listening")), true);
  assert.equal(open(state("listening"), caption, state("thinking")), true);
  // The student went on talking, so the server took the turn back.
  assert.equal(open(state("listening"), state("thinking"), state("listening")), true);
  const reply: VivaSessionEvent = { type: "audio.start", audioId: "reply", kind: "stream" };
  assert.equal(open(state("listening"), state("thinking"), reply), false);
  assert.equal(open(state("listening"), state("thinking"), reply, state("examiner"), { type: "audio.playing", value: true }), false);
  assert.equal(open(state("listening"), { type: "socket.closed" }), false);
});

test("the words beside each name tell the student what is happening", () => {
  const invite = "Just talk. I can tell when you’ve finished.";
  assert.deepEqual(words(state("listening")), { examinerDetail: null, yourDetail: null, placeholder: invite });
  assert.deepEqual(words(state("listening"), caption), { examinerDetail: null, yourDetail: "listening", placeholder: invite });
  assert.deepEqual(words(state("listening"), caption, state("thinking")), {
    examinerDetail: "is thinking about your answer", yourDetail: null, placeholder: "Your words will appear here.",
  });
  assert.equal(words(state("listening", "grant_time")).yourDetail, "Extra time added. Take your time.");
});

test("the two controls work on the student's turn, once per press", () => {
  const sent: string[] = [];
  let now = 0;
  const press = createVivaControls(frame => { sent.push(frame.type); return true; }, () => now);
  const listening = reduce(ready, state("listening"));
  assert.equal(press("control.need_time", listening), true);
  assert.equal(press("control.need_time", listening), false);
  now = 400;
  assert.equal(press("control.repeat", listening), true);
  now = 800;
  assert.equal(press("control.repeat", reduce(ready, state("thinking"))), false);
  assert.deepEqual(sent, ["control.need_time", "control.repeat"]);
});

test("no screen mentions the removed button, the old length or slots", () => {
  const root = new URL("../src/", import.meta.url);
  for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {
    if (!/\.tsx?$/.test(file)) continue;
    assert.doesNotMatch(readFileSync(new URL(file, root), "utf8"), /Done answering|2 to 10|check your slot|answer\.done/, file);
  }
});

test("while a question is made easier, the student sees that", () => {
  const simpler = { type: "state", value: "examiner", action: "rephrase" } as const;
  assert.equal(words(simpler).examinerDetail, "is asking it in easier words");
  assert.notEqual(words(state("examiner")).examinerDetail, "is asking it in easier words");
});
