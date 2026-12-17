import assert from "node:assert/strict";
import { once } from "node:events";
import { test, type TestContext } from "node:test";
import { WebSocketServer, type WebSocket } from "ws";
import { openAssemblyStt } from "../src/services/assemblyRealtimeStt.service.js";
import type { ContinuousTranscriptCallbacks } from "../src/services/elevenLabsRealtimeStt.service.js";

const ignore: ContinuousTranscriptCallbacks = { onPartial() {}, onCommitted() {}, onError: assert.fail };
const signal = () => new AbortController().signal;

function key(t: TestContext, value: string | undefined) {
  const previous = process.env.ASSEMBLYAI_API_KEY;
  if (value === undefined) delete process.env.ASSEMBLYAI_API_KEY; else process.env.ASSEMBLYAI_API_KEY = value;
  t.after(() => { if (previous === undefined) delete process.env.ASSEMBLYAI_API_KEY; else process.env.ASSEMBLYAI_API_KEY = previous; });
}

async function provider(t: TestContext, onConnection: (socket: WebSocket, query: URLSearchParams, auth?: string) => void) {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  t.after(() => { for (const socket of server.clients) socket.terminate(); server.close(); });
  server.on("connection", (socket, request) => onConnection(socket, new URL(request.url!, "ws://x").searchParams, request.headers.authorization));
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return `ws://127.0.0.1:${address.port}/`;
}
const event = (socket: WebSocket, type: string, data = {}) => socket.send(JSON.stringify({ type, ...data }));
const turn = (socket: WebSocket, transcript: string, end_of_turn = false) => event(socket, "Turn", { transcript, end_of_turn });

test("an answer ends only on commit, and a turn the service ended by itself stays in it", { timeout: 3_000 }, async t => {
  key(t, "test-key");
  let query: URLSearchParams | undefined;
  let auth: string | undefined;
  const url = await provider(t, (socket, params, authorization) => {
    query = params;
    auth = authorization;
    event(socket, "Begin");
    turn(socket, "hash table");
    turn(socket, "Hash table.", true);
    turn(socket, "slot empty");
    socket.on("message", (data, binary) => {
      if (!binary && JSON.parse(data.toString()).type === "ForceEndpoint") turn(socket, "Slot empty hai.", true);
    });
  });
  const partials: [string, number | null][] = [];
  const heard = Promise.withResolvers<void>();
  let committed = Promise.withResolvers<string>();
  const stream = await openAssemblyStt(16_000, {
    ...ignore,
    onPartial(text, probability) { if (partials.push([text, probability]) === 3) heard.resolve(); },
    onCommitted(text) { committed.resolve(text); },
  }, signal(), { topics: ["Hash tables"], terms: ["tombstone", "tombstone", "x".repeat(51)] }, url);
  await heard.promise;
  assert.deepEqual(partials, [["hash table", null], ["Hash table.", null], ["Hash table. slot empty", null]]);
  stream.commit();
  assert.equal(await committed.promise, "Hash table. Slot empty hai.");
  committed = Promise.withResolvers();
  stream.commit();
  assert.equal(await committed.promise, "Slot empty hai.", "the next answer starts empty");
  assert.equal(auth, "test-key");
  assert.equal(query?.get("mode"), "manual");
  assert.equal(query?.get("keyterms_prompt"), '["tombstone"]');
  assert.match(query?.get("prompt") ?? "", /Urdu and English about Hash tables/u);
  stream.close();
});

test("audio is cut into pieces the service accepts, and is never sent much faster than it was spoken", { timeout: 3_000 }, async t => {
  key(t, "test-key");
  const sizes: number[] = [];
  const times: number[] = [];
  const ended = Promise.withResolvers<void>();
  const url = await provider(t, socket => {
    event(socket, "Begin");
    socket.on("message", (data, binary) => {
      if (!binary) return ended.resolve();
      sizes.push((data as Buffer).length);
      times.push(Date.now());
    });
  });
  const stream = await openAssemblyStt(16_000, ignore, signal(), undefined, url);
  stream.send(Buffer.alloc(16_000));
  stream.send(Buffer.alloc(320));
  stream.commit();
  await ended.promise;
  assert.deepEqual(sizes, [3_200, 3_200, 3_200, 3_200, 3_200, 1_600]);
  assert.ok(times.at(-1)! - times[0] >= 200, "half a second of audio takes at least 200 ms");
  stream.close();
});

test("a short rest after a full piece is kept for the next one", { timeout: 3_000 }, async t => {
  key(t, "test-key");
  const sizes: number[] = [];
  const ended = Promise.withResolvers<void>();
  const url = await provider(t, socket => {
    event(socket, "Begin");
    socket.on("message", (data, binary) => { if (binary) sizes.push((data as Buffer).length); else ended.resolve(); });
  });
  const stream = await openAssemblyStt(16_000, ignore, signal(), undefined, url);
  // A frame was waiting when the silence that keeps the connection open was sent.
  stream.send(Buffer.alloc(320));
  stream.send(Buffer.alloc(3_200));
  stream.send(Buffer.alloc(2_880));
  stream.commit();
  await ended.promise;
  assert.deepEqual(sizes, [3_200, 3_200]);
  stream.close();
});

test("a refusal tells an empty balance, a bad key and a busy minute apart", { timeout: 3_000 }, async t => {
  key(t, "test-key");
  t.mock.method(console, "warn", () => {});
  for (const [error, reason] of [
    ["Unauthorized Connection: Insufficient funds", "provider_quota_exceeded"],
    ["Unauthorized Connection: Invalid API key", "provider_auth_error"],
    ["Unauthorized Connection: Too many concurrent sessions", "provider_rate_limited"],
  ]) {
    const url = await provider(t, socket => event(socket, "Error", { error_code: 1008, error }));
    await assert.rejects(openAssemblyStt(16_000, ignore, signal(), undefined, url), { code: "STT_UNAVAILABLE", reason });
  }
  const failed = Promise.withResolvers<string | undefined>();
  const url = await provider(t, socket => { event(socket, "Begin"); setTimeout(() => socket.close(1008, "Unauthorized Connection: Insufficient funds"), 20); });
  await openAssemblyStt(16_000, { ...ignore, onError: error => failed.resolve(error.reason) }, signal(), undefined, url);
  assert.equal(await failed.promise, "provider_quota_exceeded");
});

test("a missing key or an unsupported sample rate is refused before connecting", async t => {
  key(t, undefined);
  await assert.rejects(openAssemblyStt(16_000, ignore, signal()), { code: "STT_NOT_CONFIGURED" });
  key(t, "test-key");
  await assert.rejects(openAssemblyStt(96_000, ignore, signal()), { code: "BAD_AUDIO_RATE" });
});

test("the listening model can be changed in the settings", { timeout: 2_000 }, async t => {
  key(t, "test-key");
  const previous = process.env.ASSEMBLYAI_STT_MODEL;
  t.after(() => { if (previous === undefined) delete process.env.ASSEMBLYAI_STT_MODEL; else process.env.ASSEMBLYAI_STT_MODEL = previous; });
  const models: (string | null)[] = [];
  const url = await provider(t, (socket, query) => { models.push(query.get("speech_model")); event(socket, "Begin"); });
  for (const model of ["", "another-listening-model"]) {
    process.env.ASSEMBLYAI_STT_MODEL = model;
    (await openAssemblyStt(16_000, ignore, signal(), undefined, url)).close();
  }
  assert.deepEqual(models, ["assemblyai-stt-3-7-realtime-agent", "another-listening-model"]);
});
