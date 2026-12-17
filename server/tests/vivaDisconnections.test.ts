import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test, type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";
import { WebSocket } from "ws";
import { completeAttempt, CONNECTION_LOST } from "../src/viva/jobs/completeAttempt.js";
import { createVivaSessionServices } from "../src/viva/live/session.default.js";
import { createVivaSocketHandler, type VivaSocketServices } from "../src/websocket/viva.socket.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const start = Date.parse("2026-12-17T10:00:00Z");
const SERVER_COLUMNS = new Set(["participant", "grant", "outboxEvents", "evaluation"]);

/** Enough of a Prisma filter for one attempt row. Filters on other tables always match. */
function matches(row: Record<string, unknown>, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([key, want]) => {
    if (SERVER_COLUMNS.has(key)) return true;
    if (key === "OR") return (want as Record<string, unknown>[]).some(option => matches(row, option));
    const value = row[key] instanceof Date ? row[key].getTime() : row[key] ?? null;
    if (want === null || typeof want !== "object") return value === want;
    return Object.entries(want).every(([operator, operand]) => {
      const limit = operand instanceof Date ? operand.getTime() : operand;
      if (operator === "in") return (limit as unknown[]).includes(value);
      if (operator === "not") return value !== limit;
      if (value === null) return false;
      return operator === "gt" ? Number(value) > Number(limit) : operator === "lte" ? Number(value) <= Number(limit) : assert.fail(operator);
    });
  });
}

/** One attempt that students open, lose and open again, with the real claim on an in-memory row. */
function interview() {
  let at = start;
  const now = () => new Date(at);
  const guide = buildTopicGuide();
  const grant = {
    id: "grant", type: "ORIGINAL", opensAt: new Date(start - 1), closesAt: new Date(start + 60_000),
    revokedAt: null, maxAttempts: 1, slotStartsAt: null,
  };
  const row: Record<string, any> = {
    id: "attempt", participantId: "participant", grantId: "grant", socketEpoch: 0, status: "CREATED", startedAt: null, finishBy: null,
    reservationExpiresAt: new Date(start + 60_000), resumeUntil: null, activeSocketId: null, socketLeaseExpiresAt: null,
    disconnections: [], disconnectedAt: null, failureCode: null, lastActivityAt: null, endedAt: null,
  };
  const tx = {
    async $queryRaw() {},
    interviewSocketTicket: {
      async findFirst() { return { id: "ticket", userId: "student", expectedEpoch: row.socketEpoch, purpose: row.status === "CREATED" ? "START" : "RESUME" }; },
      async updateMany() { return { count: 1 }; },
    },
    assignmentInterviewAttempt: {
      async findFirst() {
        return { ...row, participant: {
          student: { fullName: "Sara" }, grants: [{ ...grant, attempts: [{ ...row, evaluation: null }] }],
          assignment: { id: "assignment", title: "Hash tables", status: "PUBLISHED", dueAt: grant.closesAt, guideVersion: 1, topicGuide: guide },
        } };
      },
      async findUnique() { return { ...row }; },
      async updateMany({ where, data }: { where: Record<string, unknown>; data: Record<string, any> }) {
        if (!matches(row, where)) return { count: 0 };
        for (const [key, value] of Object.entries(data)) row[key] = key === "socketEpoch" ? row[key] + value.increment : value;
        return { count: 1 };
      },
    },
    assignmentParticipant: { async update() {}, async updateMany() {} },
    interviewEvaluation: { async upsert() { return { generation: 1 }; } },
    evaluationOutbox: { async create() {} },
  };
  const db = { ...tx, $transaction: async (run: (client: typeof tx) => Promise<unknown>) => run(tx) };
  const unused = () => assert.fail("not part of this test");
  const services = createVivaSessionServices({
    db: db as never, enabled: true, now, logger: { error() {}, info() {} },
    loadAudio: unused, makeVoice: unused, openTranscript: unused, examine: unused,
  });
  let sockets = 0;
  return {
    row, now, services,
    wait(seconds: number) { at += seconds * 1_000; },
    connect: () => services.activate({ attemptId: "attempt", ticket: "ticket", sampleRate: 48_000, socketId: `socket-${++sockets}` }),
    sweep: () => completeAttempt({ db: db as never, now })({ attemptId: "attempt", reason: "abandoned" }),
    /** Until when the student may return, in seconds from now. */
    returnWithin: () => (row.resumeUntil.getTime() - at) / 1_000,
  };
}
type Interview = ReturnType<typeof interview>;
type Claim = Awaited<ReturnType<Interview["connect"]>>;

/** The student stays connected, and the server renews its claim every 10 seconds. */
async function stay(i: Interview, claim: Claim, seconds: number) {
  for (let passed = 0; passed < seconds; passed += 10) { i.wait(10); assert.equal(await claim.renew(i.now()), true); }
}

async function loseAndReturn(i: Interview, claim: Claim, seconds: number) {
  await claim.release(i.now());
  i.wait(seconds);
  const next = await i.connect();
  await stay(i, next, 20);
  return next;
}

test("three returns are allowed and the fourth disconnection ends the interview", async () => {
  const i = interview();
  let claim = await i.connect();
  for (const left of [300, 240, 180]) {
    i.wait(60);
    await claim.release(i.now());
    assert.equal(i.returnWithin(), left);
    i.wait(60);
    claim = await i.connect();
    i.wait(1);
  }
  assert.equal(i.row.disconnections.length, 3);
  await claim.release(i.now());
  assert.equal(i.returnWithin(), 30);
  i.wait(29);
  claim = await i.connect();
  await claim.release(i.now());
  assert.equal(i.returnWithin(), 30);
  i.wait(30);
  await assert.rejects(i.connect(), { code: "RESUME_EXPIRED" });
  const lostAt = i.row.disconnectedAt;
  assert.deepEqual(await i.sweep(), { completed: true });
  assert.equal(i.row.status, "COMPLETED");
  assert.equal(i.row.failureCode, CONNECTION_LOST);
  assert.deepEqual(i.row.disconnectedAt, lostAt);
});

test("five minutes in total are the limit, and short drops use no return", async () => {
  const i = interview();
  let claim = await i.connect();
  i.wait(30);
  claim = await loseAndReturn(i, claim, 20);
  claim = await loseAndReturn(i, claim, 20);
  claim = await loseAndReturn(i, claim, 200);
  await claim.release(i.now());
  assert.equal(i.returnWithin(), 60);
  i.wait(59);
  assert.deepEqual(await i.sweep(), { completed: false });
  i.wait(1);
  await assert.rejects(i.connect(), { code: "RESUME_EXPIRED" });
  assert.deepEqual(await i.sweep(), { completed: true });
  assert.equal(i.row.failureCode, CONNECTION_LOST);
});

test("a student in the last minute of the interview still has the whole offline time", async () => {
  const i = interview();
  const claim = await i.connect();
  await stay(i, claim, 700);
  await claim.release(i.now());
  i.wait(290);
  await i.connect();
  assert.equal(i.row.disconnections.length, 1);
});

test("a disconnection starts when the student was last heard, and never before the connection", async () => {
  const i = interview();
  const claim = await i.connect();
  i.wait(40);
  const heardAt = i.now();
  i.wait(18);
  await claim.release(heardAt);
  assert.deepEqual(i.row.disconnectedAt, heardAt);
  assert.equal(i.returnWithin(), 282);
  i.wait(2);
  const again = await i.connect();
  const claimedAt = i.now();
  await again.release(new Date(start));
  assert.deepEqual(i.row.disconnectedAt, claimedAt);
});

test("after a server crash the lost time is counted from the last activity", async () => {
  const i = interview();
  const claim = await i.connect();
  await stay(i, claim, 50);
  const heardAt = i.now().getTime();
  i.wait(20);
  await assert.rejects(i.connect(), { code: "SESSION_ALREADY_ACTIVE", retryable: true });
  i.wait(20);
  await i.connect();
  assert.deepEqual(i.row.disconnections, [{ from: heardAt, to: heardAt + 40_000 }]);
});

test("a crash after the third return still leaves time to come back, and is reported when nobody does", async () => {
  const i = interview();
  let claim = await i.connect();
  for (let drop = 0; drop < 3; drop++) claim = await loseAndReturn(i, claim, 60);
  i.wait(45);
  assert.equal(i.returnWithin() > 0, true);
  i.wait(20);
  assert.deepEqual(await i.sweep(), { completed: true });
  assert.equal(i.row.failureCode, CONNECTION_LOST);
  assert(i.row.disconnectedAt);
});

test("finishing normally, and an ending that could not be saved, are not lost connections", async () => {
  const left = interview();
  const claim = await left.connect();
  await stay(left, claim, 60);
  await claim.complete("technical_failure");
  assert.equal(left.row.status, "TECHNICAL_FAILURE");
  assert.equal(left.row.failureCode, null);

  const unsaved = interview();
  const unsavedClaim = await unsaved.connect();
  unsaved.wait(60);
  await unsavedClaim.release(null as never);
  assert.equal(unsaved.returnWithin(), 120);
  unsaved.wait(120);
  assert.deepEqual(await unsaved.sweep(), { completed: true });
  assert.equal(unsaved.row.failureCode, null);
  assert.equal(unsaved.row.disconnectedAt, null);
});

/** A browser socket without a network. It answers the server's check only while `online`. */
class FakeSocket extends EventEmitter {
  readyState: number = WebSocket.OPEN;
  bufferedAmount = 0;
  online = true;
  sent: Record<string, unknown>[] = [];
  send(data: string) { this.sent.push(JSON.parse(data)); }
  ping() { if (this.online) this.emit("pong"); }
  close() { this.end(); }
  terminate() { this.end(); }
  say(frame: object) { this.emit("message", Buffer.from(JSON.stringify(frame)), false); }
  end() {
    if (this.readyState === WebSocket.CLOSED) return;
    this.readyState = WebSocket.CLOSED;
    this.emit("close");
  }
}

async function openSocket(t: TestContext) {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: start });
  const heard: Date[] = [];
  const renewed: Date[] = [];
  const socket = new FakeSocket();
  const services: VivaSocketServices = {
    now: () => new Date(), logger: { error() {} },
    async activate() {
      return {
        async renew(at) { renewed.push(at); return true; },
        async release() {}, async complete() {},
        async createSession() {
          return { start() {}, binary() {}, finishing: () => false, async disconnect(at: Date) { heard.push(at); } } as never;
        },
      };
    },
  };
  createVivaSocketHandler(services)(socket as never);
  socket.say({ type: "hello", attemptId: "attempt", ticket: "ticket", sampleRate: 48_000 });
  await setImmediate();
  const pass = (seconds: number) => { for (let second = 0; second < seconds; second++) t.mock.timers.tick(1_000); };
  return { socket, heard, renewed, pass };
}

test("a silent connection is closed within 20 seconds, and the time of the last sign is kept", async t => {
  const { socket, heard, pass } = await openSocket(t);
  pass(62);
  assert.equal(socket.readyState, WebSocket.OPEN);
  socket.online = false;
  socket.emit("message", Buffer.alloc(8), true);
  pass(14);
  assert.equal(socket.readyState, WebSocket.OPEN);
  pass(6);
  assert.equal(socket.readyState, WebSocket.CLOSED);
  assert.deepEqual(heard, [new Date(start + 62_000)]);
});

test("a ping with an id is answered, and an old tab gets no message it does not know", async t => {
  const { socket } = await openSocket(t);
  socket.say({ type: "ping" });
  assert.deepEqual(socket.sent, []);
  socket.say({ type: "ping", id: 7 });
  assert.deepEqual(socket.sent, [{ type: "pong", id: 7 }]);
  assert.equal(socket.readyState, WebSocket.OPEN);
});
