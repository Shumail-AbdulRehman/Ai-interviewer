import assert from "node:assert/strict";
import { test } from "node:test";
import { createRecorder, type RecordedPiece } from "../src/viva/recording/recorder.js";
import { speechWav } from "../src/viva/recording/speechWav.js";

const started = new Date("2026-12-17T10:00:00Z");
const sound = (ms: number, rate = 16_000) => Buffer.alloc(Math.round(rate * ms / 1_000) * 2, 1);

function setup({ sampleRate = 16_000, waiting = { bytes: 0 }, save }: { sampleRate?: number; waiting?: { bytes: number }; save?: (piece: RecordedPiece) => Promise<string> } = {}) {
  let time = started.getTime();
  const pieces: RecordedPiece[] = [];
  const lines: [string, number][] = [];
  const waits: number[] = [];
  const errors: unknown[] = [];
  const recorder = createRecorder({
    sampleRate, waiting, startedAt: started, now: () => new Date(time),
    wait: async ms => { waits.push(ms); },
    logger: { error: (...details: unknown[]) => { errors.push(details); } },
    store: {
      save: save ?? (async piece => { pieces.push(piece); return `piece-${pieces.length}`; }),
      async setLine(id, line) { lines.push([id, line]); },
    },
  });
  function clip(audioId: string, text = audioId) {
    recorder.sent({ type: "audio.start", audioId });
    recorder.sent(Buffer.from(text));
    recorder.sent({ type: "audio.end", audioId });
  }
  return { recorder, pieces, lines, waits, errors, clip, pass(ms: number) { time += ms; } };
}

test("both voices become pieces with their transcript line, in the order they were heard", async () => {
  const { recorder, pieces, clip, pass } = setup();
  recorder.line(1, "audio-1");
  clip("audio-1");
  pass(3_000);
  recorder.student(sound(20));
  recorder.student(sound(20));
  recorder.answer(2);
  clip("audio-2");
  recorder.line(3, "audio-2");
  await recorder.settled();
  assert.deepEqual(pieces.map(({ speaker, messageSequence, startMs, durationMs, mimeType }) => [speaker, messageSequence, startMs, durationMs, mimeType]), [
    ["ASSISTANT", 1, 0, 1, "audio/mpeg"], ["USER", 2, 3_000, 40, "audio/wav"], ["ASSISTANT", 3, 3_001, 1, "audio/mpeg"],
  ]);
  assert.equal(pieces[0].audio.toString(), "audio-1");
  assert.equal(pieces[1].audio.subarray(0, 4).toString(), "RIFF");
  assert.equal(pieces[1].audio.length, 44 + 2 * 640);
});

test("words after the examiner speaks in the middle of an answer are a piece of their own on the same line", async () => {
  const { recorder, pieces, clip, pass } = setup();
  recorder.startAnswer();
  recorder.student(sound(20));
  pass(5_000);
  clip("take-your-time");
  pass(2_000);
  recorder.student(sound(40));
  recorder.answer(4);
  await recorder.settled();
  assert.deepEqual(pieces.toSorted((a, b) => a.startMs - b.startMs).map(({ messageSequence, startMs, durationMs }) => [messageSequence, startMs, durationMs]),
    [[4, 0, 20], [null, 5_000, 2], [4, 7_000, 40]]);
});

test("a line that becomes known late is added to the stored piece", async () => {
  const { recorder, pieces, lines, clip } = setup();
  clip("closing");
  await recorder.settled();
  assert.equal(pieces[0].messageSequence, null);
  recorder.line(9, "closing");
  await recorder.settled();
  assert.deepEqual(lines, [["piece-1", 9]]);
});

test("a line that becomes known while the piece is being stored is not lost", async () => {
  let finish!: (id: string) => void;
  const { recorder, lines, clip } = setup({ save: () => new Promise(resolve => { finish = resolve; }) });
  clip("question");
  await new Promise(setImmediate);
  recorder.line(5, "question");
  finish("stored");
  await recorder.settled();
  await recorder.settled();
  assert.deepEqual(lines, [["stored", 5]]);
});

test("a clip that was cut off and an answer that was thrown away are not kept", async () => {
  const { recorder, pieces, clip } = setup();
  recorder.sent({ type: "audio.start", audioId: "cut" });
  recorder.sent(Buffer.from("half"));
  clip("next");
  recorder.sent({ type: "state" });
  recorder.student(sound(20));
  recorder.startAnswer();
  recorder.answer(2);
  await recorder.settled();
  assert.deepEqual(pieces.map(({ audio }) => audio.toString()), ["next"]);
});

test("a very long answer is cut so that every file stays under the storage limit", async () => {
  const { recorder, pieces, pass } = setup();
  for (let second = 0; second < 9 * 60; second++) {
    recorder.student(sound(1_000));
    pass(1_000);
  }
  recorder.answer(2);
  await recorder.settled();
  assert.deepEqual(pieces.map(({ durationMs, startMs }) => [durationMs, startMs]), [[240_000, 0], [240_000, 240_000], [60_000, 480_000]]);
  assert.ok(pieces.every(({ audio }) => audio.length < 10_000_000));
});

test("sound from a 48 kHz microphone is stored at 16 kHz with the same length and tone", () => {
  const tone = Buffer.alloc(48_000 * 2);
  for (let index = 0; index < 48_000; index++) tone.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * index / 48_000) * 10_000), index * 2);
  const wav = speechWav([tone.subarray(0, 30_000), tone.subarray(30_000)], 48_000);
  assert.equal(wav.readUInt32LE(24), 16_000);
  assert.equal(wav.length, 44 + 16_000 * 2);
  let crossings = 0;
  let peak = 0;
  for (let offset = 46; offset < wav.length; offset += 2) {
    if (wav.readInt16LE(offset - 2) < 0 && wav.readInt16LE(offset) >= 0) crossings++;
    peak = Math.max(peak, wav.readInt16LE(offset));
  }
  assert.ok(Math.abs(crossings - 440) <= 1, `${crossings} waves`);
  assert.ok(peak > 9_500 && peak <= 10_000);
  assert.equal(speechWav([sound(100, 44_100)], 44_100).readUInt32LE(40), 3_200);
});

test("a failed upload is tried three times, then left out, and the next piece is still stored", async () => {
  let calls = 0;
  const saved: string[] = [];
  const { recorder, waits, errors, clip } = setup({
    async save({ audio }) {
      calls++;
      if (audio.toString() === "bad") throw new Error("offline");
      saved.push(audio.toString());
      return "id";
    },
  });
  clip("bad");
  clip("good");
  await recorder.settled();
  assert.equal(calls, 4);
  assert.deepEqual(waits, [2_000, 10_000]);
  assert.deepEqual(saved, ["good"]);
  assert.equal(errors.length, 1);
  assert.doesNotMatch(JSON.stringify(errors), /offline/);
});

test("waiting sound has a limit, so a dead connection cannot fill the memory", async () => {
  let finish!: (id: string) => void;
  let calls = 0;
  const { recorder, errors } = setup({ save: () => { calls++; return new Promise(resolve => { finish = resolve; }); } });
  for (let line = 1; line <= 6; line++) {
    recorder.student(sound(230_000));
    recorder.answer(line);
  }
  await new Promise(setImmediate);
  assert.equal(calls, 1);
  assert.equal(errors.length, 2);
  for (let left = 0; left < 4; left++) { finish("id"); await new Promise(setImmediate); await new Promise(setImmediate); }
  await recorder.settled();
  assert.equal(calls, 4);
});

test("the limit counts the sound of all interviews together, and frees it once stored", async () => {
  const waiting = { bytes: 0 };
  let finish!: (id: string) => void;
  const slow = setup({ waiting, save: () => new Promise(resolve => { finish = resolve; }) });
  const other = setup({ waiting });
  for (let line = 1; line <= 4; line++) {
    slow.recorder.student(sound(230_000));
    slow.recorder.answer(line);
  }
  other.recorder.student(sound(230_000));
  other.recorder.answer(1);
  await other.recorder.settled();
  assert.equal(other.errors.length, 1);
  for (let left = 0; left < 4; left++) { await new Promise(setImmediate); finish("id"); await new Promise(setImmediate); }
  await slow.recorder.settled();
  assert.equal(waiting.bytes, 0);
  other.recorder.student(sound(20));
  other.recorder.answer(2);
  await other.recorder.settled();
  assert.equal(other.pieces.length, 1);
});
