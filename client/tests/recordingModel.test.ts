import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { recordingTimeline, type RecordingPiece } from "../src/lib/recordingModel.ts";
import { createRecordingPlayer } from "../src/lib/recordingPlayer.ts";

const piece = (id: string, sequence: number | null, durationMs: number, speaker: RecordingPiece["speaker"] = "student"): RecordingPiece =>
  ({ id, speaker, sequence, durationMs, startMs: 0 });
// Line 2 has two parts, because the examiner said "Take your time" in the middle of it.
const pieces = [piece("q1", 1, 2_000, "examiner"), piece("a1", 2, 5_000), piece("wait", null, 1_000, "examiner"), piece("a2", 2, 4_000), piece("q2", 3, 3_000, "examiner")];

test("the pieces make one recording, and any moment of it can be found", () => {
  const timeline = recordingTimeline(pieces);
  assert.equal(timeline.totalMs, 15_000);
  assert.deepEqual(pieces.map((_, index) => timeline.startOf(index)), [0, 2_000, 7_000, 8_000, 12_000]);
  assert.deepEqual(timeline.placeAt(0), { index: 0, offsetMs: 0 });
  assert.deepEqual(timeline.placeAt(1_999), { index: 0, offsetMs: 1_999 });
  assert.deepEqual(timeline.placeAt(2_000), { index: 1, offsetMs: 0 });
  assert.deepEqual(timeline.placeAt(9_500), { index: 3, offsetMs: 1_500 });
  assert.equal(timeline.placeAt(15_000), null);
  assert.equal(recordingTimeline([]).totalMs, 0);
});

test("one transcript line has all its parts and nothing else", () => {
  const timeline = recordingTimeline(pieces);
  assert.equal(timeline.nextIndex(-1, 2), 1);
  assert.equal(timeline.nextIndex(1, 2), 3);
  assert.equal(timeline.nextIndex(3, 2), null);
  assert.equal(timeline.nextIndex(1, null), 2);
  assert.deepEqual([...timeline.lines], [1, 2, 3]);
});

function setup({ load, play }: { load?: (id: string) => Promise<string>; play?: () => Promise<void> } = {}) {
  const loads: string[] = [];
  const heard: [string, number][] = [];
  const released: string[] = [];
  const audio = {
    src: "", currentTime: 0, playbackRate: 1, defaultPlaybackRate: 1, paused: true,
    ontimeupdate: null as (() => void) | null, onended: null as (() => void) | null, onerror: null as (() => void) | null,
    pause() { audio.paused = true; },
    async play() { await play?.(); audio.paused = false; heard.push([audio.src, audio.currentTime]); },
  };
  const player = createRecordingPlayer({
    pieces, makeAudio: () => audio as unknown as HTMLAudioElement, wait: async () => {},
    async load(id) { loads.push(id); return load ? load(id) : `blob:${id}`; },
    release: address => { released.push(address); },
  });
  return {
    player, audio, loads, heard, released,
    async end() { audio.onended?.(); await setImmediate(); },
    time(seconds: number) { audio.currentTime = seconds; audio.ontimeupdate?.(); },
  };
}

test("play goes through every piece in order and stops at the end", async () => {
  const { player, heard, loads, end, time } = setup();
  player.toggle();
  assert.equal(player.getState().status, "loading");
  await setImmediate();
  assert.deepEqual([player.getState().status, player.getState().sequence], ["playing", 1]);
  assert.deepEqual(loads, ["q1", "a1"], "the next piece is ready early");
  time(1.5);
  assert.equal(player.getState().positionMs, 1_500);
  for (const expected of [2, null, 2, 3]) {
    await end();
    assert.equal(player.getState().sequence, expected);
  }
  await end();
  assert.deepEqual(heard.map(([address]) => address), ["blob:q1", "blob:a1", "blob:wait", "blob:a2", "blob:q2"]);
  assert.deepEqual(loads, ["q1", "a1", "wait", "a2", "q2"], "nothing is fetched twice");
  assert.deepEqual(player.getState(), { status: "paused", positionMs: 15_000, sequence: null, speed: 1 });
  player.toggle();
  await setImmediate();
  assert.deepEqual(heard.at(-1), ["blob:q1", 0], "play starts again from the beginning");
});

test("pause keeps the place, and play goes on from there", async () => {
  const { player, audio, heard, time, end } = setup();
  player.toggle();
  await setImmediate();
  await end();
  time(3);
  player.toggle();
  assert.equal(audio.paused, true);
  time(4);
  assert.equal(player.getState().positionMs, 5_000, "a late report of the element changes nothing");
  player.toggle();
  await setImmediate();
  assert.deepEqual(heard.at(-1), ["blob:a1", 3]);
});

test("the button of a line plays only that line, and a second press stops it", async () => {
  const { player, heard, end } = setup();
  player.toggleLine(2);
  await setImmediate();
  assert.equal(player.getState().sequence, 2);
  await end();
  await end();
  assert.deepEqual(heard.map(([address]) => address), ["blob:a1", "blob:a2"]);
  assert.deepEqual([player.getState().status, player.getState().positionMs], ["paused", 12_000]);
  player.toggleLine(1);
  await setImmediate();
  player.toggleLine(1);
  assert.equal(player.getState().status, "paused");
  player.toggleLine(99);
  assert.equal(player.getState().status, "paused");
  player.toggleLine(1);
  player.toggleLine(3);
  await setImmediate();
  assert.equal(heard.at(-1)?.[0], "blob:q2", "another line takes over");
});

test("moving the slider fetches only the place it rests on and stays inside the recording", async () => {
  const { player, loads, heard } = setup();
  player.seek(9_000);
  assert.deepEqual([player.getState().status, player.getState().positionMs, loads.length], ["paused", 9_000, 0]);
  player.toggle();
  await setImmediate();
  assert.deepEqual(heard.at(-1), ["blob:a2", 1]);
  loads.length = 0;
  player.seek(500);
  player.seek(2_500);
  player.seek(7_500);
  await setImmediate();
  assert.deepEqual(heard.at(-1), ["blob:wait", .5]);
  assert.deepEqual(loads, ["wait"]);
  player.seek(-5_000);
  assert.equal(player.getState().positionMs, 0);
  player.seek(99_000);
  assert.deepEqual([player.getState().status, player.getState().positionMs], ["paused", 15_000]);
});

test("the speed stays for the next pieces", async () => {
  const { player, audio, end } = setup();
  player.setSpeed(1.5);
  player.toggle();
  await setImmediate();
  assert.equal(audio.playbackRate, 1.5);
  player.setSpeed(2);
  assert.equal(audio.playbackRate, 2);
  audio.playbackRate = 1;
  await end();
  assert.equal(audio.playbackRate, 2);
});

test("a piece that cannot be fetched says so and can be tried again at the same place", async () => {
  let broken = true;
  const { player, heard } = setup({ async load(id) { if (broken) throw new Error("offline"); return `blob:${id}`; } });
  player.seek(3_000);
  player.toggle();
  await setImmediate();
  assert.deepEqual([player.getState().status, player.getState().positionMs], ["failed", 3_000]);
  broken = false;
  player.toggle();
  await setImmediate();
  assert.equal(player.getState().status, "playing");
  assert.deepEqual(heard, [["blob:a1", 1]]);
});

test("a browser that wants another click is not shown as a failure", async () => {
  const { player } = setup({ play: async () => { throw Object.assign(new Error("click first"), { name: "NotAllowedError" }); } });
  player.toggle();
  await setImmediate();
  assert.equal(player.getState().status, "paused");
});

test("leaving the page stops the sound and frees it", async () => {
  const { player, audio, released } = setup();
  player.toggle();
  await setImmediate();
  player.dispose();
  await setImmediate();
  assert.equal(audio.paused, true);
  assert.deepEqual(released, ["blob:q1", "blob:a1"]);
});
