import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { WebSocket, WebSocketServer } from "ws";
process.env.OPENAI_API_KEY = "test-key";
const { registerInterviewSocket } = await import("../src/websocket/interview.socket.js");
import { pcm16ToWav } from "../src/utils/wav.js";

async function fixture(overrides: Record<string, any> = {}) {
  const http = createServer();
  const wss = new WebSocketServer({ server: http });
  const calls: any[] = [];
  const audio = Buffer.from([0x49, 0x44, 0x33, 1, 2, 3]);
  registerInterviewSocket(wss, {
    generateQuestion: async input => { calls.push(input); return "React project mein state kaise manage ki?"; },
    textToSpeech: async () => audio,
    transcribeAudio: async wav => {
      assert.equal(wav.toString("ascii", 0, 4), "RIFF");
      assert.equal(wav.readUInt32LE(24), 44100);
      assert.deepEqual(wav.subarray(44), Buffer.from([1, 0, 2, 0]));
      return "I used React context";
    },
    ...overrides,
  });
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  const socket = new WebSocket(`ws://127.0.0.1:${(http.address() as any).port}`);
  const messages: any[] = [];
  socket.on("message", (data, binary) => messages.push(binary ? Buffer.from(data as Buffer) : JSON.parse(data.toString())));
  await once(socket, "open");
  const send = (type: string, rest = {}) => socket.send(JSON.stringify({ type, ...rest }));
  const until = async (predicate: () => boolean) => {
    const end = Date.now() + 2000;
    while (!predicate()) {
      if (Date.now() > end) throw new Error(`Timed out: ${JSON.stringify(messages)}`);
      await new Promise(resolve => setTimeout(resolve, 5));
    }
  };
  const close = async () => {
    socket.terminate();
    wss.clients.forEach(client => client.terminate());
    await new Promise<void>(resolve => wss.close(() => resolve()));
    await new Promise<void>(resolve => http.close(() => resolve()));
  };
  return { socket, messages, calls, audio, send, until, close };
}

test("first question and candidate follow-up use binary audio and wait for playback acknowledgement", async () => {
  const f = await fixture();
  try {
    f.send("interview.start", { sampleRate: 44100, cvText: "React shopping cart project" });
    f.send("interview.start", { sampleRate: 48000, cvText: "must not replace CV" });
    await f.until(() => f.messages.some(Buffer.isBuffer));
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].cvText, "React shopping cart project");
    assert.deepEqual(f.messages.at(-1), f.audio);
    assert.equal(f.messages.some(m => m.state === "LISTENING"), false);
    f.send("speech.start"); // Cannot interrupt AI.
    f.socket.send(Buffer.from([9, 0]));
    f.send("speech.end");
    f.send("assistant.audio.played");
    await f.until(() => f.messages.at(-1)?.state === "LISTENING");
    f.send("speech.start");
    f.socket.send(Buffer.from([1, 0]));
    f.socket.send(Buffer.from([2, 0]));
    f.send("speech.end");
    f.send("speech.end");
    await f.until(() => f.messages.filter(Buffer.isBuffer).length === 2);
    assert.equal(f.calls.length, 2);
    assert.equal(f.calls[1].history.at(-1).content, "I used React context");
    assert.equal(f.calls[1].cvText, f.calls[0].cvText);
    f.send("assistant.audio.played");
    await f.until(() => f.messages.at(-1)?.state === "LISTENING");
  } finally { await f.close(); }
});

test("empty TTS fails visibly without pretending playback completed", async () => {
  const f = await fixture({ textToSpeech: async () => Buffer.alloc(0) });
  try {
    f.send("interview.start", { sampleRate: 48000, cvText: "Node project" });
    await f.until(() => f.messages.some(m => m.type === "error"));
    assert.match(f.messages.find(m => m.type === "error").message, /empty audio/);
    assert.equal(f.messages.some(m => m.state === "LISTENING"), false);
  } finally { await f.close(); }
});

test("disconnect during generation cancels work and prevents TTS", async () => {
  let finish!: (value: string) => void;
  let signal: AbortSignal | undefined;
  let ttsCalls = 0;
  const f = await fixture({
    generateQuestion: (input: any) => { signal = input.signal; return new Promise(resolve => { finish = resolve; }); },
    textToSpeech: async () => { ttsCalls++; return Buffer.from("audio"); },
  });
  try {
    f.send("interview.start", { sampleRate: 48000, cvText: "Node project" });
    await f.until(() => !!signal);
    f.send("interview.end");
    await f.until(() => signal!.aborted);
    finish("late question");
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(ttsCalls, 0);
  } finally { await f.close(); }
});

test("WAV header preserves mono PCM16 and the actual sample rate", () => {
  for (const rate of [44100, 48000]) {
    const wav = pcm16ToWav(Buffer.from([0, 128, 255, 127]), rate);
    assert.equal(wav.length, 48);
    assert.equal(wav.readUInt32LE(4), 40);
    assert.equal(wav.readUInt16LE(22), 1);
    assert.equal(wav.readUInt32LE(24), rate);
    assert.equal(wav.readUInt32LE(28), rate * 2);
    assert.equal(wav.readUInt16LE(34), 16);
    assert.equal(wav.readUInt32LE(40), 4);
  }
});
