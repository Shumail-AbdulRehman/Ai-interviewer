import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import type WebSocket from "ws";
import { readConfig } from "../src/config/env.js";
import { createTtsProvider, type TtsProviderDeps } from "../src/viva/audio/ttsProvider.js";

const mp3Chunk = Buffer.from([0xff, 0xfb, 0x50, 0xc4]);
const voiceSettings = { stability: 0.5, similarity_boost: 0.8, style: 0.2, speed: 0.9 };

test("the examiner language chooses the TTS model unless an override is set", () => {
  assert.equal(readConfig({ VIVA_EXAMINER_LANGUAGE: "english" }).ELEVENLABS_TTS_MODEL, "eleven_flash_v2_5");
  assert.equal(readConfig({ VIVA_EXAMINER_LANGUAGE: "urdu_mix" }).ELEVENLABS_TTS_MODEL, "eleven_v3_conversational");
  for (const language of ["english", "urdu_mix"]) {
    assert.equal(readConfig({
      VIVA_EXAMINER_LANGUAGE: language, ELEVENLABS_TTS_MODEL: " eleven_turbo_v2_5 ",
    }).ELEVENLABS_TTS_MODEL, "eleven_turbo_v2_5");
  }
});

test("voice configuration validates the supported ranges, language, gender and script", () => {
  const defaults = readConfig({});
  assert.equal(defaults.ELEVENLABS_VOICE_STABILITY, 0.5);
  assert.equal(defaults.ELEVENLABS_VOICE_SIMILARITY, 0.75);
  assert.equal(defaults.ELEVENLABS_VOICE_STYLE, 0);
  assert.equal(defaults.ELEVENLABS_VOICE_SPEED, 1);
  assert.equal(defaults.ELEVENLABS_LANGUAGE_CODE, "ur");
  assert.equal(defaults.VIVA_EXAMINER_GENDER, "neutral");
  assert.equal(defaults.VIVA_SPEECH_SCRIPT, "roman");
  const overrides = readConfig({ ELEVENLABS_VOICE_SPEED: "0.9", ELEVENLABS_LANGUAGE_CODE: " EN ", VIVA_EXAMINER_GENDER: "female", VIVA_SPEECH_SCRIPT: "urdu" });
  assert.equal(overrides.ELEVENLABS_VOICE_SPEED, 0.9);
  assert.equal(overrides.ELEVENLABS_LANGUAGE_CODE, "en");
  assert.equal(overrides.VIVA_EXAMINER_GENDER, "female");
  assert.equal(overrides.VIVA_SPEECH_SCRIPT, "urdu");
  for (const [key, value] of [
    ["ELEVENLABS_VOICE_STABILITY", "1.1"],
    ["ELEVENLABS_VOICE_SIMILARITY", ""],
    ["ELEVENLABS_VOICE_STYLE", "-0.1"],
    ["ELEVENLABS_VOICE_SPEED", "0.69"],
    ["ELEVENLABS_LANGUAGE_CODE", "ur-PK"],
    ["VIVA_EXAMINER_GENDER", "other"],
    ["VIVA_SPEECH_SCRIPT", "latin"],
  ]) assert.throws(() => readConfig({ [key]: value }), new RegExp(key));
});

function setup(overrides: Partial<TtsProviderDeps> = {}, echoAudio = true) {
  const sockets: FakeSocket[] = [];
  const logs: object[] = [];

  class FakeSocket extends EventEmitter {
    readonly sent: object[] = [];
    closeCalls = 0;

    constructor(readonly url: URL, readonly options: WebSocket.ClientOptions) {
      super();
      sockets.push(this);
    }

    send(data: string) {
      const frame = JSON.parse(data);
      this.sent.push(frame);
      if (echoAudio && frame.flush === true && (frame.text?.trim() || frame.inputs?.length)) {
        this.receive({ audio: mp3Chunk.toString("base64") });
      }
    }

    receive(frame: object) {
      this.emit("message", Buffer.from(JSON.stringify(frame)));
    }

    close() {
      this.closeCalls++;
      this.emit("close");
    }
  }

  const provider = createTtsProvider({
    apiKey: "fake-key",
    voiceId: "voice/id",
    modelId: "eleven_flash_v2_5",
    fetch: async () => assert.fail("Unexpected HTTP request"),
    WebSocket: FakeSocket,
    now: () => new Date(),
    logger: {
      info: (_message, fields) => logs.push(fields),
      error: (_message, fields) => logs.push(fields),
    },
    ...overrides,
  });
  return { provider, sockets, logs };
}

test("the default dialogue model sends Urdu and voice settings over HTTP and WebSocket", async () => {
  const { signal } = new AbortController();
  const { provider, sockets } = setup({
    modelId: undefined,
    voiceSettings,
    fetch: async (input, init) => {
      const url = new URL(String(input));
      assert.equal(url.origin, "https://api.elevenlabs.io");
      assert.equal(url.pathname, "/v1/text-to-dialogue");
      assert.equal(url.searchParams.get("output_format"), "mp3_44100_64");
      assert.equal(init?.method, "POST");
      assert.equal(new Headers(init?.headers).get("xi-api-key"), "fake-key");
      assert.equal(init?.signal, signal);
      assert.deepEqual(JSON.parse(String(init?.body)), {
        inputs: [{ text: "Achha, HTTP2 کیسے کام کرتا ہے؟", voice_id: "voice/id" }],
        model_id: "eleven_v3_conversational",
        apply_text_normalization: "auto",
        language_code: "ur",
        settings: { stability: 0.5, similarity: 0.8 },
      });
      return new Response(mp3Chunk);
    },
  });

  assert.deepEqual(await provider.synthesize("Achha, HTTP2 کیسے کام کرتا ہے؟", { signal }), {
    audio: mp3Chunk,
    format: "mp3_44100_64",
    durationMs: null,
  });

  const stream = provider.openStream();
  const events: (Buffer | string)[] = [];
  stream.onAudio(audio => events.push(audio));
  stream.onDone(() => events.push("done"));
  const [socket] = sockets;
  assert.equal(socket.url.pathname, "/v1/text-to-dialogue/stream-input");
  assert.equal(socket.url.searchParams.get("model_id"), "eleven_v3_conversational");
  assert.equal(socket.url.searchParams.get("language_code"), "ur");
  assert.equal(socket.url.searchParams.get("apply_text_normalization"), "auto");
  socket.emit("open");
  stream.pushText("Achha, HTTP2 کیسے کام کرتا ہے؟");
  assert.deepEqual(events, [mp3Chunk]);
  stream.finish();
  assert.deepEqual(socket.sent, [
    { voices: ["voice/id"], voice_settings: { stability: 0.5, similarity_boost: 0.8 } },
    { inputs: [{ text: "Achha, HTTP2 کیسے کام کرتا ہے؟ ", voice_id: "voice/id" }], flush: true },
    { close_socket: true },
  ]);
  socket.receive({ is_final_audio_for_turn: true });
  assert.deepEqual(events, [mp3Chunk]);
  socket.receive({ is_final: true });
  assert.deepEqual(events, [mp3Chunk, "done"]);
});

test("classic TTS uses all voice settings and only sends supported language overrides", async () => {
  for (const [modelId, languageCode, expected] of [
    ["eleven_multilingual_v2", "en", undefined],
    ["eleven_flash_v2_5", "ur", undefined],
    ["eleven_flash_v2_5", "en", "en"],
  ] as const) {
    const { provider, sockets } = setup({
      modelId, languageCode, voiceSettings,
      fetch: async (input, init) => {
        assert.equal(new URL(String(input)).pathname, "/v1/text-to-speech/voice%2Fid");
        assert.deepEqual(JSON.parse(String(init?.body)), {
          text: "What happens next?", model_id: modelId, voice_settings: voiceSettings,
          apply_text_normalization: "auto", ...(expected ? { language_code: expected } : {}),
        });
        return new Response(mp3Chunk);
      },
    });
    await provider.synthesize("What happens next?");
    const stream = provider.openStream();
    const [socket] = sockets;
    socket.emit("open");
    assert.equal(socket.url.searchParams.get("model_id"), modelId);
    assert.equal(socket.url.searchParams.get("language_code"), expected ?? null);
    assert.deepEqual(socket.sent, [{ text: " ", voice_settings: voiceSettings }]);
    stream.cancel();
  }
});

test("synthesize strips markdown, collapses whitespace and preserves digits and technical punctuation", async () => {
  const { provider } = setup({
    fetch: async (_input, init) => {
      assert.equal(
        JSON.parse(String(init?.body)).text,
        "Compare HTTP2 with SHA-256, C# and api_v2. دیکھیں",
      );
      return new Response(mp3Chunk);
    },
  });

  await provider.synthesize("  ## Compare   **HTTP2** with _SHA-256_, `C#` and `api_v2`.\n> [دیکھیں](https://example.com) ");
  await assert.rejects(provider.synthesize("  **  "), { code: "TTS_INVALID_TEXT" });
});

test("stream waits for sentence punctuation and forwards later audio on the same socket", () => {
  const { provider, sockets } = setup({ modelId: "custom-model" });
  const stream = provider.openStream();
  const events: (Buffer | string)[] = [];
  stream.onAudio(audio => events.push(audio));
  stream.onDone(() => events.push("done"));
  stream.onError(error => assert.fail(error));
  const [socket] = sockets;
  assert.equal(socket.url.origin, "wss://api.elevenlabs.io");
  assert.equal(socket.url.pathname, "/v1/text-to-speech/voice%2Fid/stream-input");
  assert.equal(socket.url.searchParams.get("model_id"), "custom-model");
  assert.equal(socket.url.searchParams.get("output_format"), "mp3_44100_64");
  assert.equal(socket.url.searchParams.get("apply_text_normalization"), "auto");
  assert.equal(socket.options.headers?.["xi-api-key"], "fake-key");

  stream.pushText("  **Explain**   HTTP2 ");
  assert.deepEqual(events, []);
  socket.emit("open");
  assert.deepEqual(events, []);
  stream.pushText("  _in your words_?  ");
  assert.deepEqual(events, [mp3Chunk]);
  stream.pushText("Use an example.");
  stream.finish();
  stream.finish();
  stream.pushText("ignored after finish");
  assert.equal(sockets.length, 1);
  assert.deepEqual(socket.sent, [
    { text: " ", voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0, speed: 1 } },
    { text: "Explain HTTP2 in your words? ", flush: true },
    { text: "Use an example. " },
    { text: "" },
  ]);
  assert.deepEqual(events, [mp3Chunk]);
  const laterAudio = Buffer.from([0x12, 0x34]);
  socket.receive({ audio: laterAudio.toString("base64"), isFinal: true });
  assert.deepEqual(events, [mp3Chunk, laterAudio, "done"]);
  assert.equal(socket.closeCalls, 1);
});

test("the first flush uses twelve words across pushes, or the remaining text on finish", () => {
  const { provider, sockets } = setup({}, false);
  const stream = provider.openStream();
  sockets[0].emit("open");
  stream.pushText("If a student has already tried to look for a key,");
  assert.equal(sockets[0].sent.length, 1);
  stream.pushText("what should happen next");
  assert.deepEqual(sockets[0].sent.slice(1), [
    { text: "If a student has already tried to look for a key, what ", flush: true },
    { text: "should happen next " },
  ]);
  stream.cancel();

  const short = provider.openStream();
  short.pushText("Try again");
  short.finish();
  sockets[1].emit("open");
  assert.deepEqual(sockets[1].sent.slice(1), [{ text: "Try again ", flush: true }, { text: "" }]);
  short.cancel();
});

test("cancel closes the socket and suppresses subsequent audio, done and error callbacks", context => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const { provider, sockets } = setup({}, false);
  const stream = provider.openStream();
  const [socket] = sockets;
  stream.onAudio(() => assert.fail("Unexpected audio after cancellation"));
  stream.onDone(() => assert.fail("Unexpected completion after cancellation"));
  stream.onError(() => assert.fail("Unexpected error after cancellation"));
  socket.emit("open");
  stream.pushText("Achha");
  stream.cancel();
  stream.cancel();
  stream.pushText("ignored");
  stream.finish();
  socket.receive({ audio: mp3Chunk.toString("base64"), isFinal: true });
  socket.emit("error", new Error("late socket error"));
  context.mock.timers.tick(2_000);
  assert.equal(socket.closeCalls, 1);
  assert.equal(socket.sent.length, 1);
});

test("no audio within two seconds of the first push raises TTS_TIMEOUT even while connecting", context => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { provider, sockets, logs } = setup({}, false);
  const stream = provider.openStream();
  const errors: string[] = [];
  stream.onError(error => errors.push(error.code));
  context.mock.timers.tick(3_000);
  assert.deepEqual(errors, []);
  stream.pushText("First");
  context.mock.timers.tick(1_000);
  stream.pushText("second");
  context.mock.timers.tick(999);
  assert.deepEqual(errors, []);
  context.mock.timers.tick(1);
  assert.deepEqual(errors, ["TTS_TIMEOUT"]);
  assert.deepEqual(logs, [{ code: "TTS_TIMEOUT", operation: "stream" }]);
  assert.equal(sockets[0].closeCalls, 1);
});

test("first audio clears the deadline and an early provider disconnect reports a single error", context => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const { provider, sockets } = setup();
  const stream = provider.openStream();
  const errors: string[] = [];
  stream.onError(error => errors.push(error.code));
  stream.onDone(() => assert.fail("Unexpected completion"));
  const [socket] = sockets;
  socket.emit("open");
  stream.pushText("Explain this.");
  context.mock.timers.tick(2_000);
  assert.deepEqual(errors, []);
  socket.emit("close");
  socket.emit("error", new Error("late error"));
  assert.deepEqual(errors, ["TTS_PROVIDER_ERROR"]);
});

test("an abort signal cancels the stream, including before the socket is opened", () => {
  const { provider, sockets } = setup();
  const controller = new AbortController();
  const stream = provider.openStream({ signal: controller.signal });
  stream.onError(() => assert.fail("Abort must suppress callbacks"));
  stream.pushText("queued");
  controller.abort();
  const [socket] = sockets;
  socket.emit("open");
  assert.equal(socket.closeCalls, 1);
  assert.deepEqual(socket.sent, []);
  provider.openStream({ signal: controller.signal }).pushText("ignored");
  assert.equal(sockets.length, 1);
});

test("HTTP provider errors log the status without returning the provider's response text", async () => {
  const { provider, logs } = setup({
    fetch: async () => new Response("private provider response", { status: 403 }),
  });
  await assert.rejects(provider.synthesize("private transcript"), {
    code: "TTS_PROVIDER_ERROR",
    message: "ElevenLabs TTS request was rejected.",
  });
  assert.deepEqual(logs, [{ code: "TTS_PROVIDER_ERROR", operation: "synthesize", status: 403 }]);
});

test("default provider imports without a voice ID and reports the missing setting on first use", async context => {
  const { ELEVENLABS_VOICE_ID: voiceId, VIVA_SPEECH_PROVIDER: service } = process.env;
  delete process.env.ELEVENLABS_VOICE_ID;
  process.env.VIVA_SPEECH_PROVIDER = "elevenlabs";
  context.after(() => {
    if (service === undefined) delete process.env.VIVA_SPEECH_PROVIDER; else process.env.VIVA_SPEECH_PROVIDER = service;
    if (voiceId !== undefined) process.env.ELEVENLABS_VOICE_ID = voiceId;
  });
  const { ttsProvider } = await import("../src/viva/audio/ttsProvider.default.js");
  const expected = { code: "TTS_NOT_CONFIGURED", message: /ELEVENLABS_VOICE_ID/ };
  await assert.rejects(ttsProvider.synthesize("Achha"), expected);
  assert.throws(() => ttsProvider.openStream(), expected);
});
