import assert from "node:assert/strict";
import { test } from "node:test";
import { WebSocket, WebSocketServer } from "ws";
import { createAssignmentSocketHandler, type AssignmentSocketServices } from "../src/websocket/assignment.socket.js";

function fake(finishDelayMs = 900_000) {
  const rows: Array<{ sequence: number; role: "USER" | "ASSISTANT"; kind: "OPENING" | "QUESTION" | "DEPTH_NUDGE" | "ANSWER" | "CLOSING"; content: string; turnId: string | null; objectiveId: string | null; audioPlayedAt: Date | null }> = [];
  const finishBy = new Date(Date.now() + finishDelayMs);
  const services: AssignmentSocketServices = {
    async activate() { return { id: "a1", epoch: 1, status: "IN_PROGRESS", startedAt: new Date(), finishBy, assignmentSnapshot: {}, submissionSnapshot: {}, questionPlan: {}, pendingAssistantSequence: null }; },
    async messages() { return rows.slice(); },
    async append(input) { const row = { sequence: rows.length + 1, role: input.role, kind: input.kind, content: input.content, turnId: input.turnId ?? null, objectiveId: input.objectiveId ?? null, audioPlayedAt: null }; rows.push(row); return row; },
    async saveProgress() { return true; },
    async acknowledge(input) { const row = rows.find(item => item.sequence === input.sequence); if (!row) return false; row.audioPlayedAt = new Date(); return true; },
    async renew() { return true; }, async release() {}, async abandon() { return true; }, async complete() { return { completed: true }; },
    async question(input) { return { decision: { action: "ASK", spokenText: input.messages.some(item => item.role === "USER") ? "How did you test your solution?" : "Please explain your solution to the assigned task.", objectiveId: null }, progress: { version: 1, objectiveOrder: [], coveredObjectiveIds: [], nudgeObjectiveIds: [], evidenceSequences: {}, lastProcessedUserSequence: 0, currentObjectiveId: null, currentTrack: "implementation", coverage: {} } }; },
    async transcribe() { return "I implemented and tested the task."; }, async speak() { return Buffer.from([1, 2, 3]); },
  };
  return { services, rows, expire() { finishBy.setTime(Date.now() - 1000); } };
}
async function setup(services: AssignmentSocketServices) {
  const server = new WebSocketServer({ port: 0 });
  server.on("connection", createAssignmentSocketHandler(services));
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address(); if (!address || typeof address === "string") throw new Error("No port");
  const socket = new WebSocket(`ws://127.0.0.1:${address.port}`);
  await new Promise<void>(resolve => socket.once("open", resolve));
  const events: Array<Record<string, unknown>> = [];
  const binary: Buffer[] = [];
  socket.on("message", (value, isBinary) => { if (isBinary) binary.push(Buffer.from(value as Buffer)); else events.push(JSON.parse(value.toString())); });
  const wait = async (type: string) => { for (let i = 0; i < 100; i++) { const event = events.find(item => item.type === type); if (event) return event; await new Promise(resolve => setTimeout(resolve, 10)); } throw new Error(`Missing ${type}: ${JSON.stringify(events)}`); };
  return { socket, events, binary, wait, async close() { socket.terminate(); await new Promise<void>(resolve => server.close(() => resolve())); } };
}
function start(socket: WebSocket, extra = {}) { socket.send(JSON.stringify({ type: "interview.start", protocolVersion: 1, attemptId: "a1", ticket: "one-use", sampleRate: 48000, ...extra })); }

test("versioned start sends persisted question, metadata and one MP3 frame", async () => {
  const db = fake(); const client = await setup(db.services);
  try { start(client.socket); const meta = await client.wait("assistant.audio.meta"); assert.equal(meta.sequence, 1); assert.equal(meta.byteLength, 3); assert.deepEqual(client.binary[0], Buffer.from([1, 2, 3])); assert.equal(db.rows[0]?.kind, "OPENING"); await client.wait("interview.ready"); }
  finally { await client.close(); }
});

test("question text arrives while speech synthesis is pending", async () => {
  const db = fake();
  let finishSpeech: ((audio: Buffer) => void) | undefined;
  db.services.speak = async () => new Promise<Buffer>(resolve => { finishSpeech = resolve; });
  const client = await setup(db.services);
  try {
    start(client.socket);
    const question = await client.wait("assistant.text");
    assert.equal(question.text, "Please explain your solution to the assigned task.");
    assert.equal(db.rows[0]?.content, question.text);
    assert.equal(client.events.some(item => item.type === "assistant.audio.meta"), false);
    finishSpeech?.(Buffer.from([1, 2, 3]));
    await client.wait("assistant.audio.meta");
  } finally { await client.close(); }
});

test("wrong playback acknowledgement cannot unmute or append an answer", async () => {
  const db = fake(); const client = await setup(db.services);
  try { start(client.socket); const meta = await client.wait("assistant.audio.meta"); client.socket.send(JSON.stringify({ type: "assistant.audio.played", sequence: meta.sequence, audioId: "wrong" })); client.socket.send(JSON.stringify({ type: "speech.start", turnId: "11111111-1111-4111-8111-111111111111" })); await new Promise(resolve => setTimeout(resolve, 30)); assert.equal(db.rows.length, 1); assert.equal(client.events.some(item => item.state === "LISTENING"), false); client.socket.send(JSON.stringify({ type: "assistant.audio.played", sequence: meta.sequence, audioId: meta.audioId })); await client.wait("state"); await new Promise(resolve => setTimeout(resolve, 20)); assert.ok(db.rows[0]?.audioPlayedAt); }
  finally { await client.close(); }
});

test("one answer persists once and mismatched speech.end is ignored", async () => {
  const db = fake(); const client = await setup(db.services);
  try { start(client.socket); const meta = await client.wait("assistant.audio.meta"); client.socket.send(JSON.stringify({ type: "assistant.audio.played", sequence: meta.sequence, audioId: meta.audioId })); await new Promise(resolve => setTimeout(resolve, 20)); const turnId = "11111111-1111-4111-8111-111111111111"; client.socket.send(JSON.stringify({ type: "speech.start", turnId })); await new Promise(resolve => setTimeout(resolve, 20)); client.socket.send(Buffer.from([0, 0, 1, 0])); client.socket.send(JSON.stringify({ type: "speech.end", turnId: "wrong" })); client.socket.send(JSON.stringify({ type: "speech.end", turnId })); const transcript = await client.wait("user.transcript"); assert.equal(transcript.turnId, turnId); assert.equal(db.rows.filter(item => item.role === "USER").length, 1); }
  finally { await client.close(); }
});

test("legacy CV payload is refused before activation", async () => {
  const db = fake(); const client = await setup(db.services);
  try { start(client.socket, { cvText: "legacy" }); const error = await client.wait("error"); assert.equal(error.code, "BAD_START"); assert.equal(db.rows.length, 0); }
  finally { await client.close(); }
});

test("deadline closes an empty spoken answer instead of returning to listening", async () => {
  const db = fake(120); const client = await setup(db.services);
  try {
    start(client.socket);
    const meta = await client.wait("assistant.audio.meta");
    client.socket.send(JSON.stringify({ type: "assistant.audio.played", sequence: meta.sequence, audioId: meta.audioId }));
    await new Promise(resolve => setTimeout(resolve, 30));
    client.socket.send(JSON.stringify({ type: "speech.start", turnId: "11111111-1111-4111-8111-111111111111" }));
    await new Promise(resolve => setTimeout(resolve, 20));
    for (let i = 0; i < 100 && !client.events.some(item => item.type === "assistant.audio.meta" && Number(item.sequence) > Number(meta.sequence)); i++) await new Promise(resolve => setTimeout(resolve, 10));
    const closing = client.events.find(item => item.type === "assistant.audio.meta" && Number(item.sequence) > Number(meta.sequence));
    assert.equal(db.rows.at(-1)?.kind, "CLOSING");
    assert.ok(closing && Number(closing.sequence) > Number(meta.sequence));
  } finally { await client.close(); }
});

test("answer that began before deadline may persist during finalization grace", async () => {
  const db = fake(); const client = await setup(db.services);
  try {
    start(client.socket);
    const meta = await client.wait("assistant.audio.meta");
    client.socket.send(JSON.stringify({ type: "assistant.audio.played", sequence: meta.sequence, audioId: meta.audioId }));
    for (let i = 0; i < 100 && !client.events.some(item => item.type === "state" && item.state === "LISTENING"); i++) await new Promise(resolve => setTimeout(resolve, 10));
    client.socket.send(JSON.stringify({ type: "speech.start", turnId: "11111111-1111-4111-8111-111111111111" }));
    for (let i = 0; i < 100 && !client.events.some(item => item.type === "state" && item.state === "USER_SPEAKING"); i++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.ok(client.events.some(item => item.type === "state" && item.state === "USER_SPEAKING"));
    db.expire();
    client.socket.send(Buffer.from([0, 0, 1, 0]));
    client.socket.send(JSON.stringify({ type: "speech.end", turnId: "11111111-1111-4111-8111-111111111111" }));
    for (let i = 0; i < 100 && !db.rows.some(item => item.kind === "CLOSING"); i++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(db.rows.filter(item => item.kind === "ANSWER").length, 1);
    assert.equal(db.rows.at(-1)?.kind, "CLOSING");
  } finally { await client.close(); }
});
