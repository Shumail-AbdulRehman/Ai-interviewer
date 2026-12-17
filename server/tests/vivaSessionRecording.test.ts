import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import { createRecorder, type RecordedPiece } from "../src/viva/recording/recorder.js";
import { answerText, base, followUp, setup, type Frame } from "./vivaSessionHarness.js";

/** A session with a real recorder. Clips of the harness contain their own key, so a piece shows what was heard. */
function recorded(options: Parameters<typeof setup>[0] = {}) {
  const pieces: (RecordedPiece & { id: string })[] = [];
  let clock: ReturnType<typeof setup>["clock"] | undefined;
  const recorder = createRecorder({
    waiting: { bytes: 0 }, sampleRate: 16_000, startedAt: new Date(base), now: () => clock?.now() ?? new Date(base), wait: async () => {}, logger: { error() { assert.fail("a piece was lost"); } },
    store: {
      async save(piece) { const id = `p${pieces.length}`; pieces.push({ ...piece, id }); return id; },
      async setLine(id, line) { pieces.find(piece => piece.id === id)!.messageSequence = line; },
    },
  });
  const live = setup({ ...options, overrides: { ...options?.overrides, recorder } });
  clock = live.clock;
  // The harness has its own voice, so its frames are passed on here as session.default does.
  let at = 0;
  let sound = 0;
  function follow() {
    for (; at < live.frames.length; at++) {
      const frame: Frame = live.frames[at];
      if (frame.type === "audio.end") recorder.sent(Buffer.from(live.audio[sound++] ?? ""));
      recorder.sent(frame);
    }
  }
  return { ...live, recorder, pieces, async done() { follow(); await setImmediate(); await recorder.settled(); await recorder.settled(); }, follow };
}

const lineOf = (pieces: RecordedPiece[], speaker: RecordedPiece["speaker"]) =>
  pieces.filter(piece => piece.speaker === speaker && piece.messageSequence !== null).map(piece => piece.messageSequence);

test("the greeting, every question and every answer have their own sound on their own line", async () => {
  const live = recorded();
  await live.startAndListen();
  const run = await live.answer(answerText);
  run.say(followUp);
  live.speech.at(-1)!.done();
  await setImmediate();
  await setImmediate();
  await live.done();
  const lines = new Map(live.writes.map(row => [row.sequence, row]));
  assert.deepEqual([...lines.values()].map(({ kind }) => kind), ["OPENING", "QUESTION", "ANSWER", "QUESTION"]);
  assert.deepEqual(lineOf(live.pieces, "ASSISTANT"), [1, 2, 4]);
  assert.deepEqual(lineOf(live.pieces, "USER"), [3]);
  assert.match(live.pieces.find(piece => piece.messageSequence === 1)!.audio.toString(), /^greeting/);
  assert.match(live.pieces.find(piece => piece.messageSequence === 2)!.audio.toString(), /^topic_opener_en:/);
  assert.equal(live.pieces.find(piece => piece.messageSequence === 3)!.mimeType, "audio/wav");
});

test("pressing a button keeps the sound with the answer, not with the button press", async () => {
  const live = recorded();
  await live.startAndListen();
  live.speak("I think");
  live.session.control("think_time");
  await setImmediate();
  live.follow();
  live.speak("I think it breaks the chain");
  await live.clock.tick(600);
  live.runs.at(-1)!.moveOn();
  await setImmediate();
  await live.done();
  const [press, answer] = live.answers();
  assert.equal(press.timing.intent, "think_time");
  assert.equal(press.content, "");
  const spoken = live.pieces.filter(({ speaker }) => speaker === "USER");
  assert.deepEqual(spoken.map(({ messageSequence }) => messageSequence), [answer.sequence, answer.sequence]);
});

test("the closing words get the line that is written after they were heard", async () => {
  const live = recorded();
  await live.startAndListen();
  await live.clock.tick(720_000);
  await live.done();
  await live.clock.tick(5_000);
  await live.done();
  const closing = live.writes.find(({ kind }) => kind === "CLOSING")!;
  assert.match(live.pieces.find(piece => piece.messageSequence === closing.sequence)!.audio.toString(), /^closing/);
});

test("an unfinished answer is dropped when the connection is lost, because its question is asked again", async () => {
  const live = recorded();
  await live.startAndListen();
  live.speak("half an ans");
  await live.session.disconnect();
  await live.done();
  assert.deepEqual(live.pieces.filter(({ speaker }) => speaker === "USER"), []);
});
