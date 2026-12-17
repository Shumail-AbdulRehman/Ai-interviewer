import assert from "node:assert/strict";
import { once } from "node:events";
import { test, type TestContext } from "node:test";
import { WebSocketServer, type WebSocket } from "ws";
import { openContinuousStt, type ContinuousTranscriptCallbacks } from "../src/services/elevenLabsRealtimeStt.service.js";

const ignore: ContinuousTranscriptCallbacks = { onPartial() {}, onCommitted() {}, onError: assert.fail };
const signal = () => new AbortController().signal;

function configure(t: TestContext, values: Record<string, string | undefined> = {}) {
  for (const [key, value] of Object.entries({ ELEVENLABS_API_KEY: "test-key", ELEVENLABS_STT_API_KEY: undefined, ELEVENLABS_STT_LANGUAGE: undefined, ...values })) {
    const previous = process.env[key];
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
}

async function provider(t: TestContext, onConnection: (socket: WebSocket, query: URLSearchParams, key: unknown) => void) {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  t.after(() => { for (const socket of server.clients) socket.terminate(); server.close(); });
  server.on("connection", (socket, request) => onConnection(socket, new URL(request.url!, "ws://x").searchParams, request.headers["xi-api-key"]));
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return `ws://127.0.0.1:${address.port}/`;
}
const event = (socket: WebSocket, message_type: string, data = {}) => socket.send(JSON.stringify({ message_type, ...data }));

test("partials carry the turn probability, and an impossible one is dropped", { timeout: 2_000 }, async t => {
  configure(t, { ELEVENLABS_STT_LANGUAGE: "auto" });
  let query: URLSearchParams | undefined;
  const url = await provider(t, (socket, params) => {
    query = params;
    event(socket, "session_started");
    event(socket, "partial_transcript", { text: "slot", turn_probability: 0.4 });
    event(socket, "partial_transcript", { text: "slot empty", turn_probability: 7 });
  });
  const partials: [string, number | null][] = [];
  const both = Promise.withResolvers<void>();
  const stream = await openContinuousStt(16_000, {
    ...ignore, onPartial(text, probability) { if (partials.push([text, probability]) === 2) both.resolve(); },
  }, signal(), url);
  await both.promise;
  assert.deepEqual(partials, [["slot", 0.4], ["slot empty", null]]);
  assert.equal(query?.has("language_code"), false);
  stream.close();
});

test("a provider error during the interview is reported once with its reason", { timeout: 2_000 }, async t => {
  configure(t);
  t.mock.method(console, "warn", () => {});
  const url = await provider(t, socket => {
    event(socket, "session_started");
    socket.once("message", () => { event(socket, "quota_exceeded", { error: "Quota exhausted" }); socket.close(); });
  });
  const failures: (string | undefined)[] = [];
  const failed = Promise.withResolvers<void>();
  const stream = await openContinuousStt(16_000, { ...ignore, onError(error) { failures.push(error.reason); failed.resolve(); } }, signal(), url);
  stream.send(Buffer.alloc(3_200));
  await failed.promise;
  stream.send(Buffer.alloc(3_200));
  stream.commit();
  assert.deepEqual(failures, ["provider_quota_exceeded"]);
});

test("a refused or cancelled connection rejects", { timeout: 2_000 }, async t => {
  configure(t);
  t.mock.method(console, "warn", () => {});
  const url = await provider(t, socket => event(socket, "auth_error", { error: "bad key" }));
  await assert.rejects(openContinuousStt(16_000, ignore, signal(), url), { code: "STT_UNAVAILABLE", reason: "provider_auth_error" });
  await assert.rejects(openContinuousStt(16_000, ignore, AbortSignal.abort(), url), { reason: "aborted" });
});

test("an unsupported sample rate or a missing key is refused before connecting", async t => {
  configure(t);
  await assert.rejects(openContinuousStt(32_000, ignore, signal()), { code: "BAD_AUDIO_RATE" });
  delete process.env.ELEVENLABS_API_KEY;
  await assert.rejects(openContinuousStt(16_000, ignore, signal()), { code: "STT_NOT_CONFIGURED" });
});

test("the listening model can be changed in the settings", { timeout: 2_000 }, async t => {
  const models: (string | null)[] = [];
  const url = await provider(t, (socket, query) => { models.push(query.get("model_id")); event(socket, "session_started"); });
  for (const model of ["", "another-listening-model"]) {
    configure(t, { ELEVENLABS_STT_MODEL: model });
    (await openContinuousStt(16_000, ignore, signal(), url)).close();
  }
  assert.deepEqual(models, ["scribe_v3_live", "another-listening-model"]);
});

test("listening uses its own key when there is one", { timeout: 2_000 }, async t => {
  const keys: unknown[] = [];
  const url = await provider(t, (socket, _query, key) => { keys.push(key); event(socket, "session_started"); });
  for (const own of ["", "only-listening"]) {
    configure(t, { ELEVENLABS_STT_API_KEY: own });
    (await openContinuousStt(16_000, ignore, signal(), url)).close();
  }
  assert.deepEqual(keys, ["test-key", "only-listening"]);
});
