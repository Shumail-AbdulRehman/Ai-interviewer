import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express, { type RequestHandler } from "express";
import type { AuthRequest } from "../src/middlewares/auth.middleware.js";
import { createStudentVivaRouter } from "../src/routes/studentViva.route.js";
import { joinInterviewResponseSchema, studentInterviewsSchema } from "../src/viva/contracts/dto.js";
import { createJoinInterview, StudentJoinError } from "../src/viva/student/joinInterview.js";
import { buildStudentInterviews, createStudentInterviews, type StudentInterviewRow } from "../src/viva/student/studentInterviews.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const slot = new Date("2026-12-15T05:20:00Z");
const at = (minutes: number, seconds = 0) => new Date(slot.getTime() + minutes * 60_000 + seconds * 1000);
type Grant = StudentInterviewRow["grants"][number];
type Attempt = Grant["attempts"][number];

function attempt(overrides: Partial<Attempt> = {}): Attempt {
  return {
    id: "attempt-1", status: "IN_PROGRESS", startedAt: at(0), endedAt: null,
    resumeUntil: at(2), finishBy: at(10), socketEpoch: 4, evaluation: null,
    reservationExpiresAt: at(1), slotConsumedAt: at(0), slotRefundedAt: null,
    ...overrides,
  };
}

function original(overrides: Partial<Grant> = {}): Grant {
  return {
    id: "original", type: "ORIGINAL", slotStartsAt: slot, opensAt: at(-5), closesAt: at(15),
    revokedAt: null, maxAttempts: 1, attempts: [], ...overrides,
  };
}

function participant(grants: Grant[] = [original()]): StudentInterviewRow {
  return {
    assignment: {
      id: "assignment-1", title: "Hash tables", status: "PUBLISHED", dueAt: at(60),
      classroom: { id: "ds", name: "Data Structures" }, topicGuide: null,
    },
    grants,
  };
}

function state(row: StudentInterviewRow, now: Date) {
  const cards = buildStudentInterviews([row], now);
  assert.equal(cards.length, 1);
  return cards[0].state;
}

test("slot cards are preparing at −6, open from −5 through the last second, and closed at close", () => {
  const row = participant();
  assert.equal(state(row, at(-6)), "preparing");
  assert.equal(state(row, at(-5)), "open");
  assert.equal(state(row, at(14, 59)), "open");
  assert.equal(state(row, at(15)), "closed");
  assert.equal(state(row, at(15, 1)), "closed");
});

test("only an in-progress attempt with time left on both deadlines is resumable", () => {
  const row = participant([original({ attempts: [attempt()] })]);
  assert.equal(state(row, at(1)), "in_progress");
  assert.equal(state(row, at(2)), "closed");
  assert.equal(state(row, at(15, 1)), "closed");
  row.grants[0].attempts[0].resumeUntil = at(12);
  assert.equal(state(row, at(10)), "closed");
});

test("after admission closes, the card carries the earlier of the resume and finish deadlines", () => {
  for (const [resumeUntil, finishBy] of [[at(17), at(19)], [at(19), at(17)]]) {
    const row = participant([original({ attempts: [attempt({ startedAt: at(9), resumeUntil, finishBy })] })]);
    for (const now of [at(15), at(16, 59)]) {
      const [card] = studentInterviewsSchema.parse(buildStudentInterviews([row], now));
      assert.equal(card.state, "in_progress");
      assert.equal(card.closesAt, at(15).toISOString());
      assert.equal(card.rejoinUntil, at(17).toISOString());
    }
    for (const now of [at(17), at(17, 1)]) {
      const [card] = buildStudentInterviews([row], now);
      assert.equal(card.state, "closed");
      assert.equal(card.rejoinUntil, undefined);
    }
  }
});

test("completed and marked attempts yield done cards with elapsed seconds and no result fields", () => {
  const finished = attempt({ status: "COMPLETED", startedAt: at(0), endedAt: at(8, 40) });
  const marked = { ...finished, status: "TECHNICAL_FAILURE" as const, evaluation: { status: "READY" as const, aiScore: 8 } };
  for (const item of [finished, marked]) {
    const cards = buildStudentInterviews([participant([original({ attempts: [item] })])], at(20));
    assert.deepEqual(studentInterviewsSchema.parse(cards), [{
      assignment: { id: "assignment-1", title: "Hash tables", course: "Data Structures", classroomId: "ds" },
      slotStartsAt: slot.toISOString(),
      opensAt: at(-5).toISOString(),
      closesAt: at(15).toISOString(),
      isRetake: false,
      state: "done",
      durationSec: 520,
    }]);
  }
});

test("student card estimates use each assignment's guide and remain separate from elapsed duration", () => {
  const { topics } = buildTopicGuide();
  const shorter = participant();
  shorter.assignment.topicGuide = { topics: [topics[0], topics[1], topics[4]] };
  const longer = participant([original({ attempts: [attempt({ status: "COMPLETED", endedAt: at(3) })] })]);
  longer.assignment.id = "assignment-2";
  longer.assignment.topicGuide = { topics };

  const cards = buildStudentInterviews([shorter, longer], slot);
  assert.deepEqual(studentInterviewsSchema.parse(cards).map(card => [card.estimatedDurationSec, card.durationSec]), [
    [390, null], [660, 180],
  ]);
  assert.equal(studentInterviewsSchema.safeParse([{ ...cards[0], estimatedDurationSec: -1 }]).success, false);
  assert.equal(studentInterviewsSchema.safeParse([{ ...cards[0], topicGuide: shorter.assignment.topicGuide }]).success, false);
});

test("the newest non-revoked retake replaces the original, including after the retake closes", () => {
  const retake = original({ id: "retake", type: "RETAKE", slotStartsAt: at(80), opensAt: at(75), closesAt: at(95) });
  const revoked = { ...retake, id: "revoked", revokedAt: at(0) };
  const row = participant([revoked, retake, original()]);
  assert.deepEqual(buildStudentInterviews([row], at(0)).map(card => [card.state, card.slotStartsAt]), [
    ["preparing", at(80).toISOString()],
  ]);
  assert.equal(state(row, at(75)), "retake_open");
  assert.equal(state(row, at(95, 1)), "closed");
  assert.equal(state(participant([revoked, original({ slotStartsAt: null })]), slot), "open");
});

function joinFixture(row: StudentInterviewRow | null, now: Date) {
  const reservations: unknown[][] = [];
  const tickets: unknown[][] = [];
  const join = createJoinInterview({
    db: { assignmentParticipant: { async findFirst({ where }) {
      assert.equal(where.studentId, "student-1");
      assert.equal(where.assignmentId, "assignment-1");
      assert.deepEqual(where.assignment, {
        OR: [{ prepareStatus: "PREPARING", status: "DRAFT" }, { prepareStatus: "READY", status: { not: "DRAFT" } }],
        classroom: { memberships: { some: { userId: "student-1", role: "STUDENT", status: "ACTIVE" } } },
      });
      return row;
    } } },
    now: () => now,
    async reserveAssignmentAttempt(...args) {
      reservations.push(args);
      row?.grants.find(grant => grant.revokedAt === null)?.attempts.push(attempt({ status: "CREATED", id: "reserved" }));
      return { attemptId: "reserved", ticket: "start-ticket" };
    },
    async issueInterviewTicket(...args) {
      tickets.push(args);
      return "resume-ticket";
    },
  });
  return { join: () => join({ assignmentId: "assignment-1", studentId: "student-1" }), reservations, tickets };
}

test("join rejects before opening, at closing and afterward without issuing tickets", async () => {
  for (const [now, code] of [[at(-6), "NOT_OPEN_YET"], [at(15), "WINDOW_CLOSED"], [at(15, 1), "WINDOW_CLOSED"]] as const) {
    const fixture = joinFixture(participant(), now);
    await assert.rejects(fixture.join, { code, httpStatus: 409 });
    assert.deepEqual(fixture.reservations, []);
    assert.deepEqual(fixture.tickets, []);
  }
});

test("join rejects completed or inaccessible interviews before attempting a reservation", async () => {
  const done = joinFixture(participant([original({ attempts: [attempt({ status: "COMPLETED" })] })]), slot);
  await assert.rejects(done.join, { code: "ALREADY_DONE", httpStatus: 409 });
  assert.deepEqual(done.reservations, []);
  const missing = joinFixture(null, slot);
  await assert.rejects(missing.join, { code: "NOT_FOUND", httpStatus: 404 });
  assert.deepEqual(missing.reservations, []);
});

test("join issues a RESUME ticket with the live attempt's epoch while the slot is open", async () => {
  const row = participant([original({ attempts: [attempt()] })]);
  const fixture = joinFixture(row, at(1));
  assert.deepEqual(await fixture.join(), { attemptId: "attempt-1", ticket: "resume-ticket" });
  assert.deepEqual(fixture.tickets, [["attempt-1", "student-1", "RESUME", 4]]);
  assert.deepEqual(fixture.reservations, []);
  await assert.rejects(joinFixture(row, at(2)).join, { code: "RESUME_EXPIRED" });
});

test("join issues RESUME at and after slot close until either attempt deadline is reached", async () => {
  for (const [resumeUntil, finishBy] of [[at(17), at(19)], [at(19), at(17)]]) {
    const row = participant([original({ attempts: [attempt({ startedAt: at(9), resumeUntil, finishBy })] })]);
    for (const now of [at(14, 59), at(15), at(16, 59)]) {
      const fixture = joinFixture(row, now);
      assert.deepEqual(await fixture.join(), { attemptId: "attempt-1", ticket: "resume-ticket" });
      assert.deepEqual(fixture.tickets, [["attempt-1", "student-1", "RESUME", 4]]);
      assert.deepEqual(fixture.reservations, []);
    }
    for (const now of [at(17), at(17, 1)]) {
      const fixture = joinFixture(row, now);
      await assert.rejects(fixture.join, { code: "WINDOW_CLOSED" });
      assert.deepEqual(fixture.tickets, []);
      assert.deepEqual(fixture.reservations, []);
    }
  }
});

test("a resumable attempt on a revoked or superseded grant cannot be rejoined or projected", async () => {
  const live = attempt({ startedAt: at(14), resumeUntil: at(17), finishBy: at(24) });
  const grant = original({ attempts: [live] });
  const retake = original({ id: "retake", type: "RETAKE", slotStartsAt: at(30), opensAt: at(25), closesAt: at(45) });
  const revoked = participant([{ ...grant, revokedAt: at(15) }]);
  const replaced = participant([retake, grant]);
  for (const [row, code] of [[revoked, "NOT_FOUND"], [replaced, "NOT_OPEN_YET"]] as const) {
    const fixture = joinFixture(row, at(16));
    await assert.rejects(fixture.join, { code });
    assert.deepEqual(fixture.tickets, []);
    assert.deepEqual(fixture.reservations, []);
  }
  assert.deepEqual(buildStudentInterviews([revoked], at(16)), []);
  const [card] = buildStudentInterviews([replaced], at(16));
  assert.equal(card.state, "preparing");
  assert.equal(card.rejoinUntil, undefined);
});

test("join withholds a RESUME ticket if a retake replaces the grant during issuance", async () => {
  const row = participant([original({ attempts: [attempt({ startedAt: at(14), resumeUntil: at(17), finishBy: at(24) })] })]);
  const join = createJoinInterview({
    db: { assignmentParticipant: { findFirst: async () => row } },
    now: () => at(16),
    async reserveAssignmentAttempt() { assert.fail("a resume cannot create a reservation"); },
    async issueInterviewTicket() {
      row.grants.unshift(original({ id: "retake", type: "RETAKE" }));
      return "stale-ticket";
    },
  });
  await assert.rejects(join({ assignmentId: "assignment-1", studentId: "student-1" }), { code: "SLOT_CHANGED" });
});

test("join uses the START ticket already issued by the shared reservation at the opening instant", async () => {
  const fixture = joinFixture(participant(), at(-5));
  assert.deepEqual(await fixture.join(), { attemptId: "reserved", ticket: "start-ticket" });
  assert.deepEqual(fixture.reservations, [["assignment-1", "student-1", at(-5)]]);
  assert.deepEqual(fixture.tickets, []);
});

test("join honors the latest legacy retake when slots overlap", async () => {
  const retake = original({ id: "retake", type: "RETAKE", slotStartsAt: at(5), opensAt: at(0), closesAt: at(20) });
  const row = participant([retake, original()]);
  await assert.rejects(joinFixture(row, at(-1)).join, { code: "NOT_OPEN_YET" });
  const overlap = joinFixture(participant([retake, { ...retake, id: "older-retake" }, original()]), slot);
  assert.deepEqual(await overlap.join(), { attemptId: "reserved", ticket: "start-ticket" });
  assert.deepEqual(await joinFixture(row, slot).join(), { attemptId: "reserved", ticket: "start-ticket" });
});

test("join withholds a reservation ticket when the selected grant changes during the write", async () => {
  const row = participant();
  const join = createJoinInterview({
    db: { assignmentParticipant: { findFirst: async () => row } },
    now: () => slot,
    async reserveAssignmentAttempt() {
      row.grants[0].attempts.push(attempt({ id: "stale", status: "CREATED" }));
      row.grants.unshift(original({ id: "retake", type: "RETAKE" }));
      return { attemptId: "stale", ticket: "stale-ticket" };
    },
    async issueInterviewTicket() { assert.fail("a START reservation already issues its ticket"); },
  });
  await assert.rejects(join({ assignmentId: "assignment-1", studentId: "student-1" }), { code: "SLOT_CHANGED" });
});

test("student list queries active memberships and projects cards across classrooms", async () => {
  const first = participant();
  const second = participant();
  second.assignment = { ...first.assignment, id: "assignment-2", classroom: { id: "algo", name: "Algorithms" } };
  const list = createStudentInterviews({
    db: { assignmentParticipant: { async findMany({ where, select }) {
      assert.equal(where.studentId, "student-1");
      assert.deepEqual(where.assignment, {
        OR: [{ prepareStatus: "PREPARING", status: "DRAFT" }, { prepareStatus: "READY", status: { not: "DRAFT" } }],
        classroom: { memberships: { some: { userId: "student-1", role: "STUDENT", status: "ACTIVE" } } },
      });
      assert.deepEqual(select.grants.select.attempts.select.evaluation, { select: { status: true } });
      return [second, first];
    } } },
    now: () => slot,
  });
  assert.deepEqual((await list("student-1")).map(card => card.assignment.course), ["Data Structures", "Algorithms"]);
});

test("student router enforces auth and role, maps join errors and applies a ten-per-minute limit", async t => {
  const app = express();
  const auth: RequestHandler = (req: AuthRequest, _res, next) => {
    const id = req.get("X-Test-User");
    if (id) req.user = { id, accountRole: id === "teacher" ? "TEACHER" : "STUDENT", onboardingRequired: false };
    next();
  };
  const now = slot;
  const due = joinFixture(participant([original({ attempts: [attempt()] })]), now);
  app.use("/api", createStudentVivaRouter({
    auth,
    async list(studentId) {
      assert.equal(studentId, "student-1");
      return buildStudentInterviews([participant()], now);
    },
    async join({ assignmentId, studentId }) {
      assert.equal(studentId, "student-1");
      if (assignmentId === "too-early") throw new StudentJoinError("NOT_OPEN_YET", "Your interview window is not open yet.");
      assert.equal(assignmentId, "assignment-1");
      return due.join();
    },
  }));
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/student/viva`;
  const headers = { "X-Test-User": "student-1" };
  assert.equal((await fetch(base)).status, 401);
  assert.equal((await fetch(base, { headers: { "X-Test-User": "teacher" } })).status, 403);
  assert.equal((await fetch(`${base}/assignment-1/join`, { method: "POST", headers: { "X-Test-User": "teacher" } })).status, 403);
  const list = await fetch(base, { headers });
  assert.equal(list.status, 200);
  assert.equal(studentInterviewsSchema.parse(await list.json())[0].state, "open");
  const early = await fetch(`${base}/too-early/join`, { method: "POST", headers });
  assert.equal(early.status, 409);
  assert.equal((await early.json()).code, "NOT_OPEN_YET");
  for (let request = 0; request < 9; request++) {
    const response = await fetch(`${base}/assignment-1/join`, { method: "POST", headers });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.deepEqual(joinInterviewResponseSchema.parse(await response.json()), { attemptId: "attempt-1", ticket: "resume-ticket" });
  }
  const limited = await fetch(`${base}/assignment-1/join`, { method: "POST", headers });
  assert.equal(limited.status, 429);
  assert.equal((await limited.json()).code, "RATE_LIMITED");
  assert.equal(due.tickets.length, 9);
});
