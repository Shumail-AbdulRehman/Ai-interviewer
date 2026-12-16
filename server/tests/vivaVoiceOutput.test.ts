import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import { PHRASES, PHRASE_FAMILIES } from "../src/viva/audio/phrases.js";
import type { TtsError, TtsStream } from "../src/viva/audio/ttsProvider.js";
import { createVoiceOutput, type VoiceOutputDeps, type VoiceOutputFrame } from "../src/viva/audio/voiceOutput.js";

function fakeStream() {
  let onAudio: Parameters<TtsStream["onAudio"]>[0] | undefined;
  let onDone: Parameters<TtsStream["onDone"]>[0] | undefined;
  let onError: Parameters<TtsStream["onError"]>[0] | undefined;
  const calls: string[] = [];
  const stream: TtsStream = {
    pushText: text => { calls.push(text); },
    finish: () => { calls.push("finish"); },
    cancel: () => { calls.push("cancel"); },
    onAudio: cb => { onAudio = cb; },
    onDone: cb => { onDone = cb; },
    onError: cb => { onError = cb; },
  };
  return {
    stream,
    calls,
    audio: (audio: Buffer) => onAudio?.(audio),
    done: () => onDone?.(),
    fail: () => {
      const error: TtsError = Object.assign(new Error("TTS failed"), { code: "TTS_PROVIDER_ERROR" as const });
      onError?.(error);
    },
  };
}

function setup(overrides: Partial<VoiceOutputDeps> = {}) {
  const frames: VoiceOutputFrame[] = [];
  const warnings: unknown[][] = [];
  const errors: unknown[][] = [];
  const provider = fakeStream();
  const ack = Buffer.alloc(32 * 1024 + 19, 1);
  const fallback = Buffer.from("prepared current question");
  const closing = Buffer.from("prepared closing");
  const clips = new Map([
    ["ack_1", ack],
    ["topic_opener_en:hashing", fallback],
    ["closing", closing],
  ]);
  let time = 100;
  const voice = createVoiceOutput({
    send: frame => { frames.push(frame); },
    tts: { openStream: () => provider.stream },
    clips,
    now: () => new Date(time),
    logger: {
      warn: (...args: unknown[]) => { warnings.push(args); },
      error: (...args: unknown[]) => { errors.push(args); },
    },
    ...overrides,
  });
  return { voice, frames, warnings, errors, provider, ack, fallback, closing, setTime: (ms: number) => { time = ms; } };
}

test("a prepared ack is fully sent before already-produced stream audio", async () => {
  const frames: VoiceOutputFrame[] = [];
  let releaseSend!: () => void;
  const ackSend = new Promise<void>(resolve => { releaseSend = resolve; });
  const { voice, provider, ack, setTime } = setup({
    send(frame) {
      frames.push(frame);
      if (frames.length === 2) return ackSend;
    },
  });
  const ackId = voice.playClip("ack_1");
  const output = voice.startStream();
  const first = Buffer.from("first stream bytes");
  const second = Buffer.from("second stream bytes");

  output.pushText("Why does it happen?");
  provider.audio(first);
  await setImmediate();
  assert.deepEqual(frames, [
    { type: "audio.start", audioId: ackId, kind: "ack" },
    ack.subarray(0, 32 * 1024),
  ]);
  assert.deepEqual(provider.calls, ["Why does it happen?"]);
  assert.equal(voice.getTiming(output.audioId)?.firstAudioSentAt, undefined);

  setTime(200);
  releaseSend();
  await setImmediate();
  assert.deepEqual(frames, [
    { type: "audio.start", audioId: ackId, kind: "ack" },
    ack.subarray(0, 32 * 1024),
    ack.subarray(32 * 1024),
    { type: "audio.end", audioId: ackId },
    { type: "audio.start", audioId: output.audioId, kind: "stream" },
    first,
  ]);

  provider.audio(second);
  const done = output.finish();
  provider.done();
  assert.deepEqual(await done, { firstAudioSentAt: 200, fallbackUsed: false });
  assert.deepEqual(frames.slice(-2), [second, { type: "audio.end", audioId: output.audioId }]);
  assert.equal(voice.getTiming(ackId)?.firstAudioSentAt, 100);
  voice.notePlayed(ackId);
  voice.notePlayed(output.audioId);
});

test("a TTS error before audio replays the current question under the stream's ID", async () => {
  const { voice, provider, frames, fallback, warnings } = setup();
  const output = voice.startStream({ currentClipKey: "topic_opener_en:hashing" });
  output.pushText("Why?");
  const done = output.finish();
  provider.audio(Buffer.alloc(0));
  provider.fail();
  provider.audio(Buffer.from("late"));
  provider.done();

  assert.deepEqual(await done, {
    firstAudioSentAt: 100, fallbackUsed: true, fallbackSource: { clipKey: "topic_opener_en:hashing" },
  });
  assert.deepEqual(frames, [
    { type: "audio.start", audioId: output.audioId, kind: "prepared" },
    fallback,
    { type: "audio.end", audioId: output.audioId },
  ]);
  assert.equal(warnings.length, 1);
  voice.notePlayed(output.audioId);
});

test("a TTS open failure with no matching fallback skips the old recovery clip and unblocks the queue", async () => {
  const clips = new Map([["closing", Buffer.from("closing")], ["generic_probe_why", Buffer.from("old audio")]]);
  const { voice, frames, warnings } = setup({
    clips,
    tts: { openStream() { throw new Error("could not open"); } },
  });
  const output = voice.startStream({ currentClipKey: "topic_opener_en:missing" });
  assert.deepEqual(await output.finish(), { fallbackUsed: true });
  assert.equal(await voice.waitPlayed(output.audioId), undefined);

  const missingId = voice.playClip("missing");
  const closingId = voice.playClip("closing");
  await setImmediate();
  assert.equal(await voice.waitPlayed(missingId), undefined);
  assert.deepEqual(frames, [
    { type: "audio.start", audioId: closingId, kind: "prepared" },
    clips.get("closing"),
    { type: "audio.end", audioId: closingId },
  ]);
  assert.equal(warnings.length, 3);
  voice.notePlayed(closingId);
});

test("a stream that stalls after sending audio ends at the stream deadline without a second question", async context => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const { voice, provider, frames } = setup();
  const output = voice.startStream();
  output.pushText("Why?");
  const done = output.finish();
  const audio = Buffer.from("partial stream bytes");
  provider.audio(audio);
  await setImmediate();

  context.mock.timers.tick(15_000);
  assert.deepEqual(await done, { firstAudioSentAt: 100, fallbackUsed: false });
  assert.deepEqual(frames, [
    { type: "audio.start", audioId: output.audioId, kind: "stream" },
    audio,
    { type: "audio.end", audioId: output.audioId },
  ]);
  assert.deepEqual(provider.calls, ["Why?", "finish", "cancel"]);
  voice.notePlayed(output.audioId);
});

test("cancelAll stops queued and in-flight items and allows a new closing clip", async () => {
  const frames: VoiceOutputFrame[] = [];
  let releaseSend!: () => void;
  const pending = new Promise<void>(resolve => { releaseSend = resolve; });
  const { voice, provider, closing } = setup({
    send(frame) {
      frames.push(frame);
      if (frames.length === 2) return pending;
    },
  });
  const ackId = voice.playClip("ack_1");
  const output = voice.startStream();
  output.pushText("Why?");
  provider.audio(Buffer.from("queued stream"));
  await setImmediate();
  assert.equal(frames.length, 2);

  voice.cancelAll();
  assert.deepEqual(await output.finish(), { fallbackUsed: false });
  assert.equal(await voice.waitPlayed(ackId), undefined);
  assert.equal(await voice.waitPlayed(output.audioId), undefined);
  assert.deepEqual(provider.calls, ["Why?", "cancel"]);
  provider.audio(Buffer.from("late audio"));
  provider.fail();
  provider.done();
  releaseSend();
  await setImmediate();
  assert.equal(frames.length, 2);

  const closingId = voice.playClip("closing");
  await setImmediate();
  assert.deepEqual(frames.slice(2), [
    { type: "audio.start", audioId: closingId, kind: "prepared" },
    closing,
    { type: "audio.end", audioId: closingId },
  ]);
  voice.notePlayed(closingId);
});

test("cancelling an announced stream ends its frame sequence and keeps the next clip", async () => {
  const { voice, provider, frames, closing } = setup();
  const output = voice.startStream();
  const first = Buffer.from("first chunk");
  provider.audio(first);
  await setImmediate();
  const closingId = voice.playClip("closing");

  output.cancel();
  provider.audio(Buffer.from("late"));
  await output.finish();
  await setImmediate();
  assert.deepEqual(frames, [
    { type: "audio.start", audioId: output.audioId, kind: "stream" },
    first,
    { type: "audio.end", audioId: output.audioId },
    { type: "audio.start", audioId: closingId, kind: "prepared" },
    closing,
    { type: "audio.end", audioId: closingId },
  ]);
  assert.equal(await voice.waitPlayed(output.audioId), undefined);
  voice.notePlayed(closingId);
});

test("a failed frame send settles all queued work", async () => {
  const { voice, provider, errors } = setup({
    send(frame) {
      if (Buffer.isBuffer(frame)) return Promise.reject(new Error("socket closed"));
    },
  });
  const ackId = voice.playClip("ack_1");
  const output = voice.startStream();
  output.pushText("Why?");
  await output.finish();
  assert.equal(await voice.waitPlayed(ackId), undefined);
  assert.equal(await voice.waitPlayed(output.audioId), undefined);
  assert.deepEqual(provider.calls, ["Why?", "finish", "cancel"]);
  assert.equal(errors.length, 1);
});

test("nextAck cycles through all four keys without consecutive repeats", () => {
  const { voice } = setup();
  assert.deepEqual(Array.from({ length: 9 }, () => voice.nextAck()), [
    "ack_1", "ack_2", "ack_3", "ack_4", "ack_1", "ack_2", "ack_3", "ack_4", "ack_1",
  ]);
});

test("waitPlayed resolves on the matching acknowledgement and retains its timestamp", async () => {
  const { voice, setTime } = setup();
  const audioId = voice.playClip("closing");
  let settled = false;
  const played = voice.waitPlayed(audioId).then(at => {
    settled = true;
    return at;
  });
  voice.notePlayed(audioId); // Too early: the item is still being sent.
  await setImmediate();
  voice.notePlayed("unrelated");
  await setImmediate();
  assert.equal(settled, false);

  setTime(150);
  voice.notePlayed(audioId);
  assert.equal(await played, 150);
  setTime(200);
  voice.notePlayed(audioId);
  assert.equal(await voice.waitPlayed(audioId), 150);
});

test("waitPlayed times out after the clip duration plus three seconds", async context => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const { voice } = setup({ clips: new Map([["closing", Buffer.alloc(8_000)]]) });
  const audioId = voice.playClip("closing");
  let settled = false;
  const played = voice.waitPlayed(audioId);
  void played.then(() => { settled = true; });
  await setImmediate();

  context.mock.timers.tick(3_999);
  await setImmediate();
  assert.equal(settled, false);
  context.mock.timers.tick(1);
  assert.equal(await played, undefined);
  voice.notePlayed(audioId);
  assert.equal(await voice.waitPlayed(audioId), undefined);
});

test("phrase families offer distinct English, Roman Urdu, and Urdu-script variants for every gender", () => {
  for (const family of PHRASE_FAMILIES) {
    for (const gender of ["female", "male", "neutral"] as const) {
      for (const [language, script] of [["en", "roman"], ["ur", "roman"], ["ur", "urdu"]] as const) {
        const { voice } = setup({ gender, script, examinerLanguage: "urdu_mix" });
        const phrases = Array.from({ length: 3 }, () => voice.nextPhrase(family, language));
        assert.equal(new Set(phrases.map(({ text }) => text)).size, 3, family);
        for (const { key, text } of phrases) {
          assert.equal(PHRASES[key], text);
          assert.equal(/\p{Script=Arabic}/u.test(text), language === "ur" && script === "urdu", key);
        }
      }
    }
  }
  const genders = (["female", "male", "neutral"] as const).map(gender =>
    setup({ gender, examinerLanguage: "urdu_mix" }).voice.nextPhrase("decline", "ur").text);
  assert.match(genders[0], /sakti/);
  assert.match(genders[1], /sakta/);
  assert.doesNotMatch(genders[2], /sakt[ai]/);
});

test("selection defaults to English and avoids each family's last two variants", () => {
  const { voice } = setup({ script: "urdu" });
  for (const family of PHRASE_FAMILIES) {
    const selected = Array.from({ length: 10 }, () => voice.nextPhrase(family, "ur"));
    for (const [index, { key, text }] of selected.entries()) {
      assert.doesNotMatch(text, /\p{Script=Arabic}/u);
      assert.ok(!selected.slice(Math.max(0, index - 2), index).some(previous => previous.key === key));
    }
  }
  assert.equal(voice.nextPhrase("greeting").key, "greeting_2");
  assert.equal(setup().voice.nextPhrase("greeting").key, "greeting");
});

test("named greetings and closings are synthesized once at startup and played from the session cache", async () => {
  const synthesized: string[] = [];
  const { voice, frames } = setup({
    tts: {
      openStream() { throw new Error("unexpected stream"); },
      async synthesize(text) {
        synthesized.push(text);
        return { audio: Buffer.from(text), format: "mp3_44100_64", durationMs: null };
      },
    },
  });
  await Promise.all([voice.prepareNamePhrases("  Ayesha Khan "), voice.prepareNamePhrases("Ayesha")]);
  await voice.prepareNamePhrases("Ayesha");
  const greeting = voice.nextPhrase("greeting");
  const closing = voice.nextPhrase("closing");
  assert.match(greeting.text, /Ayesha/);
  assert.match(closing.text, /Ayesha/);
  assert.deepEqual(synthesized, [greeting.text, closing.text]);
  assert.ok(synthesized.every(text => !text.includes("Khan")));
  const ids = [voice.playClip(greeting.key), voice.playClip(closing.key), voice.playClip(closing.key)];
  await setImmediate();
  assert.deepEqual(frames.filter(Buffer.isBuffer), [greeting.text, closing.text, closing.text].map(text => Buffer.from(text)));
  for (const id of ids) voice.notePlayed(id);
});

test("a failed stream uses an easier clip if the supplied current clip is unavailable", async () => {
  const easier = Buffer.from("prepared easier question");
  const { voice, provider, frames } = setup({ clips: new Map([["topic_easier_en:hashing", easier]]) });
  const output = voice.startStream({ currentClipKey: "missing", easierClipKey: "topic_easier_en:hashing" });
  provider.fail();
  assert.equal((await output.finish()).fallbackUsed, true);
  assert.deepEqual(frames.filter(Buffer.isBuffer), [easier]);
  voice.notePlayed(output.audioId);
});

test("a failed stream replays previously streamed question audio in preference to an easier clip", async () => {
  const { voice, provider, frames } = setup({ clips: new Map([["easier", Buffer.from("easier")]]) });
  const current = voice.startStream({});
  const currentAudio = [Buffer.from("current question"), Buffer.from(" continued")];
  for (const part of currentAudio) provider.audio(part);
  provider.done();
  await current.finish();
  voice.notePlayed(current.audioId);
  frames.length = 0;

  const output = voice.startStream({ currentAudioId: current.audioId, easierClipKey: "easier" });
  provider.fail();
  assert.equal((await output.finish()).fallbackUsed, true);
  assert.deepEqual(frames.filter(Buffer.isBuffer), [Buffer.concat(currentAudio)]);
  voice.notePlayed(output.audioId);
});

test("the prepared phrase catalog no longer contains the referent-free fallback", () => {
  assert.ok(Object.values(PHRASES).every(text => !text.includes("aisa kyun hota hai")));
});

test("a generated acknowledgement with audio ready in time keeps the ack frame kind", async () => {
  const { voice, provider, frames } = setup();
  const audioId = voice.playAck("Okay.");
  const generated = Buffer.from("generated ack");
  provider.audio(generated);
  provider.done();
  await setImmediate();
  assert.deepEqual(provider.calls, ["Okay.", "finish"]);
  assert.deepEqual(frames, [{ type: "audio.start", audioId, kind: "ack" }, generated, { type: "audio.end", audioId }]);
  voice.notePlayed(audioId);
});

test("an absent generated acknowledgement plays a prepared variant without opening a stream", async () => {
  const { voice, provider, frames, ack } = setup();
  const ackId = voice.playAck();
  await setImmediate();
  assert.deepEqual(provider.calls, []);
  assert.deepEqual(frames.filter(Buffer.isBuffer), [ack.subarray(0, 32 * 1024), ack.subarray(32 * 1024)]);
  voice.notePlayed(ackId);
});

test("a late generated acknowledgement falls back to a prepared variant before the question", async context => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const { voice, provider, frames, ack, fallback } = setup();
  const ackId = voice.playAck("Okay.");
  const questionId = voice.playClip("topic_opener_en:hashing");
  provider.audio(Buffer.from("partial generated acknowledgement"));
  context.mock.timers.tick(300);
  provider.done();
  await setImmediate();
  assert.deepEqual(frames.filter(Buffer.isBuffer), [ack.subarray(0, 32 * 1024), ack.subarray(32 * 1024), fallback]);
  assert.deepEqual(provider.calls, ["Okay.", "finish", "cancel"]);
  voice.notePlayed(ackId);
  voice.notePlayed(questionId);
});
