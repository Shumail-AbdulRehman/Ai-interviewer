import assert from "node:assert/strict";
import { test } from "node:test";
import { readConfig } from "../src/config/env.js";
import { createAssemblyTtsProvider } from "../src/viva/audio/assemblyTtsProvider.js";
import { logSpeechSetup } from "../src/viva/audio/speechSetup.js";

type Reply = { status?: number; audio?: string; headers?: Record<string, string>; after?: Promise<void> };

function setup(replies: Reply[], options: { modelId?: string } = {}) {
  const sent: { text: string; model_id: string; stream: boolean; language: string; signal?: AbortSignal | null }[] = [];
  const waits: number[] = [];
  const provider = createAssemblyTtsProvider({
    apiKey: "test-key", voiceId: "aai-peter", language: "english", now: () => new Date(), logger: { info() {}, error() {} }, ...options,
    async wait(ms) { waits.push(ms); },
    async fetch(_url, init) {
      const reply = replies[sent.length] ?? {};
      sent.push({ ...JSON.parse(init!.body as string), signal: init!.signal });
      await reply.after;
      return new Response(reply.audio ?? "mp3", { status: reply.status ?? 200, headers: reply.headers });
    },
  });
  return { provider, sent, waits };
}

test("sentences are requested as soon as they are complete and played in order", async () => {
  const first = Promise.withResolvers<void>();
  const { provider, sent } = setup([{ audio: "one", after: first.promise }, { audio: "two" }]);
  const stream = provider.openStream();
  const audio: string[] = [];
  const done = Promise.withResolvers<void>();
  stream.onAudio(chunk => audio.push(chunk.toString()));
  stream.onDone(done.resolve);
  stream.onError(error => done.reject(error));
  stream.pushText("Right, so the slot is marked as deleted.");
  assert.equal(sent.length, 1, "the first sentence does not wait for the next one");
  stream.pushText("What happens");
  stream.pushText("to the search?");
  stream.finish();
  assert.deepEqual(sent.map(({ text }) => text), ["Right, so the slot is marked as deleted.", "What happens to the search?"]);
  first.resolve();
  await done.promise;
  assert.deepEqual(audio, ["one", "two"]);
});

test("a short first sentence is spoken with the next one, and cancelling stops the requests", async () => {
  const { provider, sent } = setup([{ after: new Promise(() => {}) }]);
  const stream = provider.openStream();
  stream.onError(assert.fail);
  stream.pushText("Right.");
  assert.equal(sent.length, 0);
  stream.pushText("What happens to the search?");
  assert.equal(sent[0].text, "Right. What happens to the search?");
  stream.cancel();
  assert.equal(sent[0].signal?.aborted, true);
});

test("a refused stream reports an error once", async () => {
  const { provider } = setup([{ status: 402 }]);
  const stream = provider.openStream();
  const failed = Promise.withResolvers<string>();
  stream.onDone(() => assert.fail("not done"));
  stream.onError(error => failed.resolve(error.code));
  stream.pushText("What happens to the search?");
  stream.finish();
  assert.equal(await failed.promise, "TTS_PROVIDER_ERROR");
});

test("a recording waits when the account is at its limit, and fails at once for other refusals", async () => {
  const busy = setup([{ status: 429, headers: { "retry-after": "7" } }, { audio: "clip" }]);
  const { audio, format } = await busy.provider.synthesize("**Why?**");
  assert.equal(audio.toString(), "clip");
  assert.equal(format, "mp3_44100_64");
  assert.deepEqual(busy.waits, [7_000]);
  assert.equal(busy.sent[0].text, "Why?");
  const empty = setup([{ status: 402 }]);
  await assert.rejects(empty.provider.synthesize("Why?"), { code: "TTS_PROVIDER_ERROR" });
  assert.equal(empty.sent.length, 1);
});

test("ElevenLabs stays the speech service until the setting is changed", () => {
  assert.equal(readConfig({}).VIVA_SPEECH_PROVIDER, "elevenlabs");
  assert.equal(readConfig({ VIVA_SPEECH_PROVIDER: "assemblyai" }).ASSEMBLYAI_VOICE_ID, "aai-peter");
  assert.throws(() => readConfig({ VIVA_SPEECH_PROVIDER: "other" }), /VIVA_SPEECH_PROVIDER/u);
});

test("listening and voice can use different services, and each model can be changed", async () => {
  const services = (env: NodeJS.ProcessEnv) => {
    const { VIVA_LISTENING_PROVIDER, VIVA_VOICE_PROVIDER } = readConfig(env);
    return [VIVA_LISTENING_PROVIDER, VIVA_VOICE_PROVIDER];
  };
  assert.deepEqual(services({}), ["elevenlabs", "elevenlabs"]);
  // The live server has only the old setting. It keeps working.
  assert.deepEqual(services({ VIVA_SPEECH_PROVIDER: "assemblyai" }), ["assemblyai", "assemblyai"]);
  assert.deepEqual(services({ VIVA_SPEECH_PROVIDER: "assemblyai", VIVA_LISTENING_PROVIDER: "elevenlabs", VIVA_VOICE_PROVIDER: " " }), ["elevenlabs", "assemblyai"]);
  assert.deepEqual(services({ VIVA_VOICE_PROVIDER: "assemblyai" }), ["elevenlabs", "assemblyai"]);
  assert.throws(() => readConfig({ VIVA_LISTENING_PROVIDER: "other" }), /VIVA_LISTENING_PROVIDER/u);
  assert.throws(() => readConfig({ VIVA_VOICE_PROVIDER: "other" }), /VIVA_VOICE_PROVIDER/u);

  const empty = readConfig({ ASSEMBLYAI_STT_MODEL: "", ASSEMBLYAI_TTS_MODEL: "", ELEVENLABS_STT_MODEL: "", ELEVENLABS_TTS_MODEL: "" });
  assert.deepEqual([empty.ASSEMBLYAI_STT_MODEL, empty.ASSEMBLYAI_TTS_MODEL, empty.ELEVENLABS_STT_MODEL, empty.ELEVENLABS_TTS_MODEL],
    ["assemblyai-stt-3-7-realtime-agent", "assemblyai-tts-1-1", "scribe_v3_live", "eleven_flash_v2_5"]);

  const other = setup([{ audio: "clip" }], { modelId: "another-voice-model" });
  await other.provider.synthesize("Why?");
  assert.equal(other.sent[0].model_id, "another-voice-model");
});

test("the start of the server names the services in use and warns about a missing key", () => {
  const env = { VIVA_LISTENING_PROVIDER: "elevenlabs", VIVA_VOICE_PROVIDER: "assemblyai", ASSEMBLYAI_API_KEY: "secret-key" };
  const infos: unknown[][] = [], warnings: unknown[][] = [];
  const log = { info: (...args: unknown[]) => infos.push(args), warn: (...args: unknown[]) => warnings.push(args) };
  logSpeechSetup(readConfig(env), env, log);
  assert.deepEqual(infos, [["Viva speech: listening elevenlabs (scribe_v3_live), voice assemblyai (assemblyai-tts-1-1)"]]);
  assert.deepEqual(warnings, [["Viva speech is missing settings: ELEVENLABS_API_KEY"]]);
  assert.doesNotMatch(JSON.stringify([infos, warnings]), /secret/u);

  infos.length = warnings.length = 0;
  logSpeechSetup(readConfig(env), { ...env, ELEVENLABS_STT_API_KEY: "only-listening" }, log);
  assert.deepEqual(warnings, [], "listening has a key of its own");
  infos.length = 0;
  const voice = { VIVA_LISTENING_PROVIDER: "assemblyai", VIVA_VOICE_PROVIDER: "elevenlabs", ASSEMBLYAI_API_KEY: "a", ELEVENLABS_API_KEY: "b" };
  logSpeechSetup(readConfig(voice), voice, log);
  assert.deepEqual(warnings, [["Viva speech is missing settings: ELEVENLABS_VOICE_ID"]]);
});
