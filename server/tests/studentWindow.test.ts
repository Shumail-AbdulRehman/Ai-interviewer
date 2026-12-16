import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import type { Prisma } from "../src/generated/prisma/client.js";
import { createAttemptReservation } from "../src/services/attemptReservation.service.js";
import { studentInterviewsSchema } from "../src/viva/contracts/dto.js";
import { createVivaSessionServices } from "../src/viva/live/session.default.js";
import { createJoinInterview } from "../src/viva/student/joinInterview.js";
import {
  buildStudentInterviews, createStudentInterviews, type StudentInterviewRow,
} from "../src/viva/student/studentInterviews.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const opens = new Date("2026-12-13T09:00:00Z");
const deadline = new Date("2026-12-15T09:00:00Z");
const retakeClose = new Date("2026-12-16T09:00:00Z");
const before = (time: Date) => new Date(time.getTime() - 1);
type Grant = StudentInterviewRow["grants"][number];
type Attempt = Grant["attempts"][number];

function grant(overrides: Partial<Grant> = {}): Grant {
  return {
    id: "original", type: "ORIGINAL", revokedAt: null, slotStartsAt: null,
    opensAt: opens, closesAt: deadline, maxAttempts: 1, attempts: [], ...overrides,
  };
}

function row(grants: Grant[] = [grant()]): StudentInterviewRow {
  return {
    assignment: {
      id: "assignment", title: "Hash tables", status: "PUBLISHED", dueAt: deadline,
      topicGuide: null, classroom: { id: "ds", name: "Data Structures" },
    },
    grants,
  };
}

function reservationAttempt(expiresAt: Date): Attempt {
  return {
    id: "reserved", status: "CREATED", startedAt: null, endedAt: null, evaluation: null,
    resumeUntil: null, finishBy: null, socketEpoch: 0, reservationExpiresAt: expiresAt,
    slotConsumedAt: null, slotRefundedAt: null,
  };
}

function joinFixture(participant: StudentInterviewRow, at: Date, expectedGrant: Grant) {
  const reservations: Date[] = [];
  const join = createJoinInterview({
    db: { assignmentParticipant: { findFirst: async () => participant } },
    now: () => at,
    async reserveAssignmentAttempt(assignmentId, studentId, now) {
      assert.equal(assignmentId, participant.assignment.id);
      assert.equal(studentId, "student");
      reservations.push(now);
      expectedGrant.attempts.push(reservationAttempt(expectedGrant.closesAt));
      return { attemptId: "reserved", ticket: "start-ticket" };
    },
    async issueInterviewTicket() { assert.fail("START uses the reservation ticket"); },
  });
  return { join: () => join({ assignmentId: participant.assignment.id, studentId: "student" }), reservations };
}

function card(participant: StudentInterviewRow, now: Date) {
  const cards = studentInterviewsSchema.parse(buildStudentInterviews([participant], now));
  assert.equal(cards.length, 1);
  return cards[0];
}

function activationFixture(participant: StudentInterviewRow, attemptGrant: Grant, at: Date, purpose: "START" | "RESUME" = "START") {
  const [attempt] = attemptGrant.attempts;
  const guide = buildTopicGuide();
  const ticket = purpose === "START" ? "start-ticket" : "resume-ticket";
  const tokenHash = createHash("sha256").update(ticket).digest("hex");
  const writes: Prisma.AssignmentInterviewAttemptUpdateManyMutationInput[] = [];
  let consumed = false;
  const tx = {
    async $queryRaw() {},
    interviewSocketTicket: {
      async findFirst({ where }: { where: Prisma.InterviewSocketTicketWhereInput }) {
        if (consumed || where.attemptId !== attempt.id || where.tokenHash !== tokenHash) return null;
        return { id: "ticket", userId: "student", expectedEpoch: attempt.socketEpoch, purpose };
      },
      async updateMany() { consumed = true; return { count: 1 }; },
    },
    assignmentInterviewAttempt: {
      async findFirst({ where }: { where: Prisma.AssignmentInterviewAttemptWhereInput }) {
        if (where.id !== attempt.id || attemptGrant.revokedAt) return null;
        if (where.grant && "slotStartsAt" in where.grant && where.grant.slotStartsAt && !attemptGrant.slotStartsAt) return null;
        return {
          ...attempt, participantId: "participant", grantId: attemptGrant.id, grant: attemptGrant, assignmentSnapshot: { topicGuide: guide },
          participant: {
            ...participant, student: { fullName: "Sara Ahmed" },
            assignment: { ...participant.assignment, topicGuide: guide },
          },
        };
      },
      async updateMany({ data }: { data: typeof writes[number] }) { writes.push(data); return { count: 1 }; },
    },
    assignmentParticipant: { async update() {} },
  };
  const db = { $transaction: async (run: (client: typeof tx) => Promise<unknown>) => run(tx) };
  const services = createVivaSessionServices({
    db: db as unknown as Parameters<typeof createVivaSessionServices>[0]["db"], enabled: true, now: () => at,
    logger: { error() {}, info() {} },
    async loadAudio() { assert.fail("Activation cannot load audio"); },
    makeVoice() { assert.fail("Activation cannot create a voice output"); },
    async openTranscript() { assert.fail("Activation cannot open STT"); },
    async transcribeFallback() { assert.fail("Activation cannot transcribe"); },
    judge() { assert.fail("Activation cannot judge"); },
  });
  return {
    activate: (join = { attemptId: attempt.id, ticket }) => services.activate({ ...join, sampleRate: 48_000, socketId: "socket" }),
    writes,
    ticketConsumed: () => consumed,
  };
}

test("an original without a slot lists and accepts START from opening through the last millisecond", async () => {
  for (const at of [opens, new Date("2026-12-14T18:20:00Z"), before(deadline)]) {
    const participant = row();
    assert.deepEqual(card(participant, at), {
      assignment: { id: "assignment", title: "Hash tables", course: "Data Structures", classroomId: "ds" },
      slotStartsAt: null, opensAt: opens.toISOString(), closesAt: deadline.toISOString(),
      isRetake: false, state: "open", durationSec: null,
    });
    const fixture = joinFixture(participant, at, participant.grants[0]);
    const joined = await fixture.join();
    assert.deepEqual(joined, { attemptId: "reserved", ticket: "start-ticket" });
    assert.deepEqual(fixture.reservations, [at]);
    const activation = activationFixture(participant, participant.grants[0], at);
    await activation.activate(joined);
    assert.equal(activation.ticketConsumed(), true);
    assert.equal(activation.writes[0]?.status, "IN_PROGRESS");
    assert.deepEqual(activation.writes[0]?.slotConsumedAt, at);
  }
});

test("the original closes at the assignment deadline and join rejects without reserving", async () => {
  const participant = row([grant({ closesAt: retakeClose })]);
  assert.equal(card(participant, deadline).state, "closed");
  assert.equal(card(participant, deadline).closesAt, deadline.toISOString());
  for (const [at, code] of [[before(opens), "NOT_OPEN_YET"], [deadline, "WINDOW_CLOSED"], [retakeClose, "WINDOW_CLOSED"]] as const) {
    const fixture = joinFixture(participant, at, participant.grants[0]);
    await assert.rejects(fixture.join, { code });
    assert.deepEqual(fixture.reservations, []);
  }
});

test("a post-deadline retake opens immediately and closes at its independent cutoff", async () => {
  const retakeOpen = new Date(deadline.getTime() + 60_000);
  for (const at of [retakeOpen, before(retakeClose)]) {
    const retake = grant({ id: "retake", type: "RETAKE", opensAt: retakeOpen, closesAt: retakeClose });
    const participant = row([retake, grant()]);
    const retakeCard = card(participant, at);
    assert.equal(retakeCard.state, "retake_open");
    assert.equal(retakeCard.isRetake, true);
    assert.equal(retakeCard.opensAt, retakeOpen.toISOString());
    assert.equal(retakeCard.closesAt, retakeClose.toISOString());
    const joined = await joinFixture(participant, at, retake).join();
    assert.deepEqual(joined, { attemptId: "reserved", ticket: "start-ticket" });
    const activation = activationFixture(participant, retake, at);
    await activation.activate(joined);
    assert.equal(activation.writes[0]?.status, "IN_PROGRESS");
    assert.equal(card(participant, retakeClose).state, "closed");
    const expired = joinFixture(participant, retakeClose, retake);
    await assert.rejects(expired.join, { code: "WINDOW_CLOSED" });
    assert.deepEqual(expired.reservations, []);
  }
});

test("legacy slots keep their start time and admit only inside their stored window", async () => {
  const slotStartsAt = new Date("2026-12-13T09:05:00Z");
  const closesAt = new Date("2026-12-13T09:20:00Z");
  const legacy = grant({ slotStartsAt, closesAt });
  const participant = row([legacy]);
  assert.equal(card(participant, opens).slotStartsAt, slotStartsAt.toISOString());
  assert.equal(card(participant, opens).state, "open");
  const joined = await joinFixture(participant, opens, legacy).join();
  assert.deepEqual(joined, { attemptId: "reserved", ticket: "start-ticket" });
  const activation = activationFixture(participant, legacy, opens);
  await activation.activate(joined);
  assert.equal(activation.writes[0]?.status, "IN_PROGRESS");
  await assert.rejects(joinFixture(participant, before(opens), legacy).join, { code: "NOT_OPEN_YET" });
  await assert.rejects(joinFixture(participant, closesAt, legacy).join, { code: "WINDOW_CLOSED" });
});

test("activation rejects an original or retake at its cutoff even when the reservation is still valid", async () => {
  const later = new Date(retakeClose.getTime() + 60_000);
  const original = grant({ closesAt: retakeClose, attempts: [reservationAttempt(later)] });
  const retake = grant({ id: "retake", type: "RETAKE", opensAt: deadline, closesAt: retakeClose, attempts: [reservationAttempt(later)] });
  for (const [target, at] of [[original, deadline], [retake, retakeClose]] as const) {
    const activation = activationFixture(row([target]), target, at);
    await assert.rejects(activation.activate, { code: "INTERVIEW_WINDOW_CLOSED" });
    assert.equal(activation.ticketConsumed(), false);
    assert.deepEqual(activation.writes, []);
  }
});

test("a newer usable retake or revocation invalidates a ticket for the original grant", async () => {
  const original = grant({ attempts: [reservationAttempt(deadline)] });
  const retake = grant({ id: "retake", type: "RETAKE", closesAt: retakeClose });
  const participant = row([retake, original]);
  const superseded = activationFixture(participant, original, opens);
  await assert.rejects(superseded.activate, { code: "TICKET_INVALID" });
  assert.equal(superseded.ticketConsumed(), false);

  original.revokedAt = opens;
  const revoked = activationFixture(row([original]), original, opens);
  await assert.rejects(revoked.activate, { code: "TICKET_INVALID" });
  assert.equal(revoked.ticketConsumed(), false);
});

test("usable open windows sort by closing time and newer unusable grants do not hide them", () => {
  const revocation = grant({ id: "revoked", type: "RETAKE", closesAt: retakeClose, revokedAt: opens });
  const expired = grant({ id: "expired", type: "RETAKE", closesAt: opens, opensAt: before(opens) });
  const future = grant({ id: "future", type: "RETAKE", opensAt: deadline, closesAt: retakeClose });
  const first = row([revocation, expired, future, grant()]);
  const second = row([grant({ type: "RETAKE", closesAt: before(deadline) })]);
  second.assignment.id = "sooner";
  const closed = row([expired]);
  closed.assignment.id = "closed-earliest";
  assert.deepEqual(buildStudentInterviews([closed, first, second], opens).map(item => [item.assignment.id, item.state]), [
    ["sooner", "retake_open"], ["assignment", "open"], ["closed-earliest", "closed"],
  ]);
});

test("an enrolled student can see a preparing assignment before its grant is published", async () => {
  const participant = row([]);
  participant.assignment.status = "DRAFT";
  const list = createStudentInterviews({
    db: { assignmentParticipant: { async findMany({ where }) {
      assert.equal(where.studentId, "student");
      assert.equal(where.grants, undefined);
      assert.ok(where.assignment && "classroom" in where.assignment);
      assert.deepEqual(where.assignment.classroom, {
        memberships: { some: { userId: "student", role: "STUDENT", status: "ACTIVE" } },
      });
      return [participant];
    } } },
    now: () => opens,
  });
  const [preparing] = await list("student");
  assert.equal(preparing.state, "preparing");
  assert.equal(preparing.opensAt, null);
  assert.equal(preparing.closesAt, deadline.toISOString());
  const fixture = joinFixture(participant, opens, grant());
  await assert.rejects(fixture.join, { code: "NOT_OPEN_YET" });
  assert.deepEqual(fixture.reservations, []);
});

test("a consumed grant is unavailable and an expired retake leaves the completed original visible", async () => {
  const consumed = {
    ...reservationAttempt(deadline), status: "ABANDONED" as const, startedAt: opens, slotConsumedAt: opens,
  };
  const original = grant({ attempts: [consumed] });
  const expired = grant({ id: "expired", type: "RETAKE", opensAt: before(deadline), closesAt: retakeClose });
  const participant = row([expired, original]);
  assert.equal(card(participant, opens).state, "preparing");
  assert.equal(card(row([original]), opens).state, "closed");
  const fixture = joinFixture(row([original]), opens, original);
  await assert.rejects(fixture.join, { code: "INTERVIEW_UNAVAILABLE" });
  assert.deepEqual(fixture.reservations, []);

  original.attempts[0] = { ...consumed, status: "COMPLETED", endedAt: new Date(opens.getTime() + 300_000) };
  assert.equal(card(participant, deadline).state, "retake_open");
  const finished = card(participant, retakeClose);
  assert.equal(finished.state, "done");
  assert.equal(finished.isRetake, false);
  assert.equal(finished.durationSec, 300);
});

test("a published deadline can close while an already activated window attempt stays resumable", async () => {
  const resumeUntil = new Date(deadline.getTime() + 120_000);
  const participant = row([grant({ attempts: [{
    ...reservationAttempt(deadline), status: "IN_PROGRESS", startedAt: before(deadline),
    slotConsumedAt: before(deadline), finishBy: retakeClose, resumeUntil, socketEpoch: 4,
  }] })]);
  const [active] = buildStudentInterviews([participant], deadline);
  assert.equal(active.state, "in_progress");
  assert.equal(active.rejoinUntil, resumeUntil.toISOString());
  let at = deadline;
  const join = createJoinInterview({
    db: { assignmentParticipant: { findFirst: async () => participant } },
    now: () => at,
    async reserveAssignmentAttempt() { assert.fail("A resume cannot make a START reservation"); },
    async issueInterviewTicket(...args) {
      assert.deepEqual(args, ["reserved", "student", "RESUME", 4]);
      return "resume-ticket";
    },
  });
  const input = { assignmentId: participant.assignment.id, studentId: "student" };
  const joined = await join(input);
  assert.deepEqual(joined, { attemptId: "reserved", ticket: "resume-ticket" });
  const activation = activationFixture(participant, participant.grants[0], at, "RESUME");
  await activation.activate(joined);
  assert.deepEqual(activation.writes[0]?.socketEpoch, { increment: 1 });
  assert.equal(activation.writes[0]?.slotConsumedAt, undefined);
  at = resumeUntil;
  await assert.rejects(() => join(input), { code: "WINDOW_CLOSED" });
});

test("the reservation transaction chooses the newest usable grant and bounds retry tickets by its cutoff", async () => {
  const retake = grant({ id: "retake", type: "RETAKE", opensAt: deadline, closesAt: retakeClose });
  const older = grant({ ...retake, id: "older" });
  const participant = row([retake, older, grant()]);
  const writes: { grantId: string; reservationExpiresAt: Date }[] = [];
  const tickets: { attemptId: string; purpose: string; expiresAt: Date }[] = [];
  let reservation: (Attempt & { grantId: string }) | null = null;
  const tx = {
    async $queryRaw() {},
    assignmentParticipant: { async findFirst() {
      return { ...participant, id: "participant", assignment: { ...participant.assignment, assessmentPlan: {} }, attempts: [] };
    } },
    assignmentInterviewAttempt: {
      async findFirst() { return reservation; },
      async create({ data }: { data: { grantId: string; reservationExpiresAt: Date } }) {
        writes.push(data);
        reservation = { ...reservationAttempt(data.reservationExpiresAt), grantId: data.grantId };
        retake.attempts.push(reservation);
        return reservation;
      },
    },
    interviewSocketTicket: { async create({ data }: { data: typeof tickets[number] }) { tickets.push(data); } },
  };
  const db = { $transaction: async (run: (client: typeof tx) => Promise<unknown>) => run(tx) };
  const reserve = createAttemptReservation({
    db: db as unknown as Parameters<typeof createAttemptReservation>[0]["db"],
    settleExpired: async () => ({ reservations: 0, timedOut: 0, resumeExpired: 0 }),
  });
  const first = await reserve("assignment", "student", new Date(retakeClose.getTime() - 10_000));
  const retry = await reserve("assignment", "student", before(retakeClose));
  assert.equal(writes.length, 1);
  assert.equal(writes[0].grantId, retake.id);
  assert.deepEqual(writes[0].reservationExpiresAt, retakeClose);
  assert.equal(first.attemptId, retry.attemptId);
  assert.notEqual(first.ticket, retry.ticket);
  assert.deepEqual(tickets.map(({ attemptId, purpose, expiresAt }) => [attemptId, purpose, expiresAt]), [
    [first.attemptId, "START", retakeClose], [first.attemptId, "START", retakeClose],
  ]);
  retake.revokedAt = before(retakeClose);
  await assert.rejects(() => reserve("assignment", "student", before(retakeClose)), { code: "SLOT_CHANGED" });
  assert.equal(tickets.length, 2);
});
