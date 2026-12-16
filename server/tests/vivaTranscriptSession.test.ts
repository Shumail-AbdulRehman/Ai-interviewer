import assert from "node:assert/strict";
import { once } from "node:events";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import { WebSocketServer } from "ws";
import { openContinuousStt, type ContinuousTranscriptCallbacks } from "../src/services/elevenLabsRealtimeStt.service.js";
import { createTranscriptSession } from "../src/viva/live/transcriptSession.js";

const frame = (value = 1) => Buffer.alloc(640, value);

function setup({ refuse = 0 } = {}) {
  let time = 0;
  const timers = new Set<{ at: number; callback(): void }>();
  const connections: { callbacks: ContinuousTranscriptCallbacks; sent: Buffer[]; commits: number; closed: boolean }[] = [];
  const partials: string[] = [];
  let degraded = 0;
  const session = createTranscriptSession({
    onPartial: text => partials.push(text),
    onDegraded() { degraded++; },
  }, {
    sampleRate: 16_000, now: () => new Date(time), logger: { error() {} },
    schedule(callback, delayMs) {
      const timer = { at: time + delayMs, callback };
      timers.add(timer);
      return () => { timers.delete(timer); };
    },
    async open(_rate, callbacks) {
      if (refuse-- > 0) throw new Error("refused");
      const connection = { callbacks, sent: [] as Buffer[], commits: 0, closed: false };
      connections.push(connection);
      return { send(audio) { connection.sent.push(audio); }, commit() { connection.commits++; }, close() { connection.closed = true; } };
    },
  });
  async function tick(ms: number) {
    const end = time + ms;
    for (;;) {
      const next = [...timers].filter(timer => timer.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      timers.delete(next);
      time = next.at;
      next.callback();
      await setImmediate();
    }
    time = end;
  }
  return { session, connections, partials, tick, degraded: () => degraded, last: () => connections.at(-1)! };
}

test("three answers use one connection and each gets only its own words", async () => {
  const { session, connections, partials, last } = setup();
  session.connect();
  await setImmediate();
  for (const words of ["first answer", "second answer", "third answer"]) {
    session.startAnswer();
    session.audio(frame());
    last().callbacks.onPartial(words.slice(0, 5), 0.2);
    const finished = session.finishAnswer("partial");
    // Text that is still on its way belongs to the finished answer, not to the next one.
    last().callbacks.onPartial(`${words} late`, 0.2);
    last().callbacks.onCommitted(`${words}.`);
    assert.deepEqual(await finished, { text: `${words}.`, pcm: frame() });
    last().callbacks.onPartial("between answers", 0.2);
  }
  assert.equal(connections.length, 1);
  assert.equal(last().commits, 3);
  assert.deepEqual(partials, ["first", "secon", "third"]);
});

test("a long answer that the service splits is joined again", async () => {
  const { session, partials, last } = setup();
  session.startAnswer();
  await setImmediate();
  session.audio(frame());
  last().callbacks.onCommitted("The first part.");
  last().callbacks.onPartial("and the rest", 0.5);
  assert.deepEqual(partials, ["The first part. and the rest"]);
  const finished = session.finishAnswer("");
  last().callbacks.onCommitted("and the rest of it.");
  assert.equal((await finished).text, "The first part. and the rest of it.");
});

test("idle time sends small keep-alives on the same connection", async () => {
  const { session, connections, tick, last } = setup();
  session.connect();
  await setImmediate();
  await tick(60_000);
  assert.equal(connections.length, 1);
  assert.equal(last().sent.length, 12);
  assert.ok(last().sent.every(audio => audio.length === 3_200 && audio.every(byte => byte === 0)));
});

test("audio spoken before the connection opens is not lost", async () => {
  const { session, last } = setup();
  session.startAnswer();
  session.audio(frame(1));
  session.audio(frame(2));
  await setImmediate();
  assert.deepEqual(last().sent, [frame(1), frame(2)]);
});

test("a dropped connection reopens with the answer so far, and a second drop reports degraded", async () => {
  const { session, connections, degraded, last } = setup();
  session.startAnswer();
  await setImmediate();
  session.audio(frame(1));
  last().callbacks.onError(new Error("gone"));
  await setImmediate();
  assert.equal(connections.length, 2);
  assert.deepEqual(last().sent, [frame(1)]);
  assert.equal(degraded(), 0);
  connections[0].callbacks.onPartial("from the old connection", 0.5);
  session.audio(frame(2));
  last().callbacks.onError(new Error("gone"));
  await setImmediate();
  assert.deepEqual([connections.length, degraded()], [2, 1]);
  assert.deepEqual(await session.finishAnswer("best"), { text: "best", pcm: Buffer.concat([frame(1), frame(2)]) });

  // The next answer gets a fresh start.
  session.startAnswer();
  await setImmediate();
  assert.equal(connections.length, 3);
});

test("a commit without a reply uses the best partial text and protects the next answer", async () => {
  const { session, connections, tick, partials, last } = setup();
  session.startAnswer();
  await setImmediate();
  session.audio(frame());
  const finished = session.finishAnswer("heard so far");
  await tick(2_500);
  assert.equal((await finished).text, "heard so far");
  session.startAnswer();
  await setImmediate();
  assert.equal(connections.length, 2);
  connections[0].callbacks.onCommitted("late final text");
  last().callbacks.onPartial("new answer", 0.5);
  assert.deepEqual(partials, ["new answer"]);
});

test("an old connection is replaced between answers", async () => {
  const { session, connections, tick } = setup();
  session.connect();
  await setImmediate();
  await tick(9 * 60_000);
  session.startAnswer();
  await setImmediate();
  assert.equal(connections.length, 2);
  assert.equal(connections[0].closed, true);
});

test("closing stops everything, and a failed start reports degraded only during an answer", async () => {
  const { session, connections, degraded } = setup({ refuse: 2 });
  session.startAnswer();
  await setImmediate();
  await setImmediate();
  assert.deepEqual([connections.length, degraded()], [0, 1]);
  session.close();
  session.startAnswer();
  await setImmediate();
  assert.equal(connections.length, 0);
});

test("the service opens in manual mode, batches audio and keeps the socket across commits", async t => {
  const previous = process.env.ELEVENLABS_API_KEY;
  process.env.ELEVENLABS_API_KEY = "test-key";
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  t.after(() => {
    if (previous === undefined) delete process.env.ELEVENLABS_API_KEY; else process.env.ELEVENLABS_API_KEY = previous;
    for (const socket of server.clients) socket.terminate();
    server.close();
  });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const sizes: [number, boolean][] = [];
  let query: URLSearchParams | undefined;
  server.on("connection", (socket, request) => {
    query = new URL(request.url!, "ws://x").searchParams;
    socket.send(JSON.stringify({ message_type: "session_started" }));
    socket.on("message", raw => {
      const chunk = JSON.parse(raw.toString());
      sizes.push([Buffer.from(chunk.audio_base_64, "base64").length, chunk.commit]);
      if (!chunk.commit) return;
      const count = sizes.filter(([, commit]) => commit).length;
      socket.send(JSON.stringify(count === 2 ? { message_type: "commit_throttled", error: "slow down" } : { message_type: "committed_transcript", text: ` text ${count} ` }));
    });
  });
  const committed: string[] = [];
  const received: (() => void)[] = [];
  const stream = await openContinuousStt(16_000, {
    onPartial() {}, onError: assert.fail, onCommitted(text) { committed.push(text); received.shift()?.(); },
  }, new AbortController().signal, `ws://127.0.0.1:${address.port}/`);
  const next = () => new Promise<void>(resolve => { received.push(resolve); });
  for (let index = 0; index < 6; index++) stream.send(frame());
  for (let count = 0; count < 3; count++) {
    const reply = next();
    stream.commit();
    await reply;
  }
  assert.deepEqual(committed, ["text 1", "", "text 3"]);
  assert.deepEqual(sizes, [[3_200, false], [640, true], [3_200, true], [3_200, true]]);
  assert.equal(query?.get("commit_strategy"), "manual");
  assert.deepEqual([query?.get("language_code"), query?.get("secondary_languages")], ["ur", "en"]);
  stream.close();
});
