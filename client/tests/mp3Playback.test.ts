import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { createMp3Playback, playbackSpeed } from "../src/lib/mp3Playback.ts";

type Player = { playbackRate: number; defaultPlaybackRate: number; preservesPitch: boolean };

/** Play one item and return what the audio element, or the other way of playing, was told. */
async function play(t: TestContext, rate: unknown, streams = true) {
  const players: Player[] = [];
  const buffered: object[] = [];
  const replace = (name: "MediaSource" | "Audio", value: unknown) => {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => { if (before) Object.defineProperty(globalThis, name, before); else Reflect.deleteProperty(globalThis, name); });
  };
  replace("MediaSource", class { static isTypeSupported() { return streams; } });
  replace("Audio", class {
    playbackRate = 1; defaultPlaybackRate = 1; preservesPitch = false;
    constructor() { players.push(this); }
    set src(_: string) { this.playbackRate = this.defaultPlaybackRate; }
    async play() {} pause() {} removeAttribute() {} load() {}
  });
  t.mock.method(URL, "createObjectURL", () => "blob:mp3");
  t.mock.method(URL, "revokeObjectURL", () => {});
  const playback = createMp3Playback({
    context: {
      currentTime: 0, async decodeAudioData() { return {}; },
      createBufferSource() {
        const source = { playbackRate: { value: 1 }, connect() {}, disconnect() {}, start() {}, stop() {} };
        buffered.push(source.playbackRate);
        return source;
      },
    } as unknown as AudioContext,
    onStarted() {}, onPlayed() {}, onPendingChange() {}, onPlayingChange() {}, onError() { assert.fail("playback failed"); },
  });
  playback.setSpeed(rate);
  playback.start("line");
  playback.append(Uint8Array.from([1]).buffer);
  playback.end("line");
  await Promise.resolve();
  playback.stopAll();
  return { players, buffered };
}

test("the examiner is played slower with the same pitch", async t => {
  const { players: [player] } = await play(t, 0.9);
  assert.deepEqual([player.playbackRate, player.defaultPlaybackRate, player.preservesPitch], [0.9, 0.9, true]);
});

test("a browser that cannot stream plays at normal speed, because slowing down would change the voice", async t => {
  const { players, buffered } = await play(t, 0.9, false);
  assert.deepEqual([players.length, buffered], [0, [{ value: 1 }]]);
});

test("without a usable speed the voice plays normally", async t => {
  for (const rate of [undefined, null, "0.9", 0, 0.5, 1.4, Number.NaN]) assert.equal(playbackSpeed(rate), 1, String(rate));
  assert.equal(playbackSpeed(0.8), 0.8);
  const { players: [player] } = await play(t, undefined);
  assert.equal(player.playbackRate, 1);
});
