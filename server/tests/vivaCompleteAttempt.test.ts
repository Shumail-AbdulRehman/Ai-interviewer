import assert from "node:assert/strict";
import test from "node:test";
import type { Prisma } from "../src/generated/prisma/client.js";
import { settleExpiredStudentAttempts } from "../src/services/studentAttemptRecovery.service.js";
import {
  completeAttempt,
  type CompletionReason,
} from "../src/viva/jobs/completeAttempt.js";
import { sweepAbandoned, type SweepAbandonedDeps } from "../src/viva/jobs/sweepAbandoned.js";
import { VIVA_MARK_EVENT } from "../src/viva/queues.js";

const now = new Date("2026-12-11T12:00:00Z");
const earlier = new Date(now.getTime() - 60_000);

function setup({
  primaryAttemptId = null as string | null,
  generation = 0,
  status = "IN_PROGRESS",
  startedAt = earlier as Date | null,
  endedAt = null as Date | null,
  reservationExpiresAt = now,
  prepareStatus = "READY" as "READY" | null,
  hasOutbox = false,
  participantCompletedAt = null as Date | null,
} = {}) {
  let state = {
    attempt: { participantId: "participant", status, startedAt, endedAt },
    attemptUpdate: null as Prisma.AssignmentInterviewAttemptUpdateManyMutationInput | null,
    participant: { primaryAttemptId, status: "IN_PROGRESS", completedAt: participantCompletedAt },
    evaluation: generation > 0
      ? { generation, status: "FAILED", retryCount: 3, failureCode: "MARKING_FAILED" as string | null }
      : null,
    outbox: (hasOutbox ? [{ attemptId: "attempt", generation: 1, eventType: VIVA_MARK_EVENT }] : []) as Prisma.EvaluationOutboxUncheckedCreateInput[],
  };
  let failOutbox = false;
  const scans: boolean[] = [];
  function matchesRecovery(where: Prisma.AssignmentInterviewAttemptWhereInput, current: typeof state) {
    assert.deepEqual(where.startedAt, { not: null });
    assert.equal(where.evaluation, null);
    assert.deepEqual(where.outboxEvents, { none: {} });
    const [stranded, active] = where.OR!;
    assert.deepEqual(stranded, { status: "ABANDONED" });
    assert.equal(active.status, "IN_PROGRESS");
    assert.equal((active.OR?.[0]?.resumeUntil as { lte: Date }).lte, now);
    const participant = where.participant as Prisma.AssignmentParticipantWhereInput;
    assert.deepEqual(participant.assignment, { prepareStatus: "READY" });
    return prepareStatus === "READY" && current.attempt.startedAt !== null
      && !current.evaluation && current.outbox.length === 0
      && (current.attempt.status === stranded.status || current.attempt.status === active.status);
  }
  let lastTransaction = Promise.resolve();
  const db = {
    assignmentInterviewAttempt: {
      async findMany({ where }: Prisma.AssignmentInterviewAttemptFindManyArgs) {
        const { studentId } = where?.participant as Prisma.AssignmentParticipantWhereInput;
        const eligible = (studentId === undefined || studentId === "student") && matchesRecovery(where!, state);
        scans.push(eligible);
        return eligible ? [{ id: "attempt" }] : [];
      },
      async updateMany({ where, data }: Prisma.AssignmentInterviewAttemptUpdateManyArgs) {
        if (where?.status === "CREATED") {
          assert.deepEqual(where, { participant: { studentId: "student" }, status: "CREATED", reservationExpiresAt: { lte: now } });
          if (state.attempt.status !== "CREATED" || reservationExpiresAt > now) return { count: 0 };
          state.attempt.status = data.status as string;
          state.attemptUpdate = data;
          return { count: 1 };
        }
        assert.deepEqual(where?.participant, { studentId: "student", assignment: { prepareStatus: null } });
        return { count: 0 };
      },
    },
    interviewEvaluation: { async findMany() { return []; } },
    $transaction(run: (tx: unknown) => Promise<unknown>) {
      const result = lastTransaction.then(() => transact(run));
      lastTransaction = result.then(() => {}, () => {});
      return result;
    },
  } as unknown as SweepAbandonedDeps["db"];

  async function transact(run: (tx: unknown) => Promise<unknown>) {
    const draft = structuredClone(state);
    const result = await run({
      assignmentInterviewAttempt: {
        async findUnique() {
          return draft.attempt;
        },
        async updateMany({ where, data }: Prisma.AssignmentInterviewAttemptUpdateManyArgs) {
          assert.equal(where?.id, "attempt");
          if (typeof where.status === "object") {
            assert.deepEqual(where.status.in, ["IN_PROGRESS", "COMPLETING"]);
          } else {
            assert.equal(where.status, draft.attempt.status);
            if (!matchesRecovery(where, draft)) return { count: 0 };
          }
          assert.equal(typeof data.status, "string");
          draft.attempt.status = data.status as string;
          draft.attemptUpdate = data;
          return { count: 1 };
        },
      },
      assignmentParticipant: {
        async update({ data }: Prisma.AssignmentParticipantUpdateArgs) {
          draft.participant.status = data.status as string;
          draft.participant.completedAt = data.completedAt as Date;
        },
        async updateMany({ where, data }: Prisma.AssignmentParticipantUpdateManyArgs) {
          if (where?.OR) {
            const completedAt = data.completedAt as Date;
            assert.deepEqual(where, { id: "participant", OR: [{ completedAt: null }, { completedAt: { lt: completedAt } }] });
            if (draft.participant.completedAt && draft.participant.completedAt >= completedAt) return { count: 0 };
            draft.participant.status = data.status as string;
            draft.participant.completedAt = completedAt;
            return { count: 1 };
          }
          assert.deepEqual(where, { id: "participant", primaryAttemptId: null });
          if (draft.participant.primaryAttemptId !== null) return { count: 0 };
          draft.participant.primaryAttemptId = data.primaryAttemptId as string;
          return { count: 1 };
        },
      },
      interviewEvaluation: {
        async upsert({ create, update }: Prisma.InterviewEvaluationUpsertArgs) {
          if (draft.evaluation) {
            const increment = update.generation as { increment: number };
            draft.evaluation = {
              generation: draft.evaluation.generation + increment.increment,
              status: update.status as string,
              retryCount: update.retryCount as number,
              failureCode: update.failureCode as null,
            };
          } else {
            draft.evaluation = {
              generation: create.generation!,
              status: create.status!,
              retryCount: 0,
              failureCode: null,
            };
          }
          return { generation: draft.evaluation.generation };
        },
      },
      evaluationOutbox: {
        async create({ data }: { data: Prisma.EvaluationOutboxUncheckedCreateInput }) {
          if (failOutbox) throw new Error("outbox unavailable");
          draft.outbox.push(data);
        },
      },
    });
    state = draft;
    return result;
  }
  return {
    finish: completeAttempt({ db, now: () => now }),
    reserveRecovery: () => settleExpiredStudentAttempts(db, "student", now),
    sweep: () => sweepAbandoned({ db, boss: { async findJobs() { return []; } } })({ now }),
    scans,
    read: () => state,
    failOutbox: (fail = true) => { failOutbox = fail; },
  };
}

const cases = [
  ["completed", "COMPLETED"],
  ["left", "COMPLETED"],
  ["time", "COMPLETED"],
  ["abandoned", "COMPLETED"],
  ["technical_failure", "TECHNICAL_FAILURE"],
] as const satisfies readonly [CompletionReason, string][];

for (const [reason, status] of cases) {
  test(`${reason} closes the attempt and queues marking atomically`, async () => {
    const { finish, read } = setup();
    assert.deepEqual(await finish({ attemptId: "attempt", reason }), { completed: true });
    const { attempt, attemptUpdate, participant, evaluation, outbox } = read();
    assert.equal(attempt.status, status);
    assert.equal(attemptUpdate?.endedAt, now);
    assert.equal(attemptUpdate?.activeSocketId, null);
    assert.equal(attemptUpdate?.resumeUntil, null);
    assert.deepEqual(attemptUpdate?.socketEpoch, { increment: 1 });
    assert.deepEqual(participant, { primaryAttemptId: "attempt", status: "COMPLETED", completedAt: now });
    assert.deepEqual(evaluation, { status: "QUEUED", generation: 1, retryCount: 0, failureCode: null });
    assert.deepEqual(outbox, [{ attemptId: "attempt", generation: 1, eventType: VIVA_MARK_EVENT }]);
  });
}

test("repeating completion after either terminal status leaves the evaluation and outbox alone", async () => {
  for (const reason of ["completed", "technical_failure"] as const) {
    const { finish, read } = setup();
    await finish({ attemptId: "attempt", reason });
    const original = read();
    assert.deepEqual(await finish({ attemptId: "attempt", reason: "left" }), { completed: false });
    assert.deepEqual(read(), original);
    assert.equal(read().outbox.length, 1);
  }
});

test("completion preserves an existing primary and queues a fresh generation of an existing evaluation", async () => {
  const { finish, read } = setup({ primaryAttemptId: "older-attempt", generation: 7 });
  await finish({ attemptId: "attempt", reason: "completed" });
  assert.equal(read().participant.primaryAttemptId, "older-attempt");
  assert.deepEqual(read().evaluation, { generation: 8, status: "QUEUED", retryCount: 0, failureCode: null });
  assert.deepEqual(read().outbox, [{ attemptId: "attempt", generation: 8, eventType: VIVA_MARK_EVENT }]);
});

test("an outbox write failure rolls back the attempt, participant, and evaluation", async () => {
  const { finish, read, failOutbox } = setup();
  const original = structuredClone(read());
  failOutbox();
  await assert.rejects(finish({ attemptId: "attempt", reason: "completed" }), /outbox unavailable/);
  assert.deepEqual(read(), original);
});

for (const first of ["reservation", "sweep"]) {
  test(`${first}-first recovery queues exactly one marking generation`, async () => {
    const { reserveRecovery, sweep, read, scans } = setup();
    if (first === "reservation") {
      await reserveRecovery();
      assert.deepEqual(await sweep(), { abandoned: 0, requeued: 0 });
    } else {
      assert.deepEqual(await sweep(), { abandoned: 1, requeued: 0 });
      await reserveRecovery();
    }
    assert.deepEqual(scans, [true, false]);
    assert.equal(read().attempt.status, "COMPLETED");
    assert.equal(read().evaluation?.generation, 1);
    assert.deepEqual(read().outbox, [{ attemptId: "attempt", generation: 1, eventType: VIVA_MARK_EVENT }]);
  });
}

test("concurrent recovery scans can both see the attempt but finalize it once", async () => {
  const { reserveRecovery, sweep, read, scans } = setup();
  await Promise.all([reserveRecovery(), sweep()]);
  assert.deepEqual(scans, [true, true]);
  await reserveRecovery();
  assert.deepEqual(scans, [true, true, false]);
  assert.equal(read().evaluation?.generation, 1);
  assert.equal(read().outbox.length, 1);
});

test("recovery marks a stranded abandonment and preserves its original end time", async () => {
  const { reserveRecovery, sweep, read } = setup({ status: "ABANDONED", endedAt: earlier });
  await reserveRecovery();
  assert.deepEqual(await sweep(), { abandoned: 0, requeued: 0 });
  assert.equal(read().attempt.status, "COMPLETED");
  assert.deepEqual(read().attemptUpdate?.endedAt, earlier);
  assert.deepEqual(read().participant.completedAt, earlier);
  assert.equal(read().participant.primaryAttemptId, "attempt");
  assert.equal(read().evaluation?.generation, 1);
  assert.equal(read().outbox.length, 1);
});

test("failed recovery leaves an abandoned attempt available for the sweep to retry", async () => {
  const { reserveRecovery, sweep, read, failOutbox } = setup({ status: "ABANDONED", endedAt: earlier });
  const original = structuredClone(read());
  failOutbox();
  await assert.rejects(reserveRecovery(), /outbox unavailable/);
  assert.deepEqual(read(), original);
  failOutbox(false);
  assert.deepEqual(await sweep(), { abandoned: 1, requeued: 0 });
  assert.equal(read().evaluation?.generation, 1);
});

test("the sweep repairs stranded abandonment without replacing a newer completion or primary", async () => {
  const options = { status: "ABANDONED", endedAt: earlier, participantCompletedAt: now, primaryAttemptId: "newer" };
  const { sweep, read } = setup(options);
  assert.deepEqual(await sweep(), { abandoned: 1, requeued: 0 });
  assert.deepEqual(read().participant.completedAt, now);
  assert.equal(read().participant.primaryAttemptId, "newer");
  assert.equal(read().outbox.length, 1);
});

test("recovery leaves stranded rows with existing marking work, legacy rows, and unstarted rows alone", async () => {
  for (const excluded of [{ generation: 3 }, { hasOutbox: true }, { prepareStatus: null }, { startedAt: null }] as const) {
    const { reserveRecovery, sweep, read } = setup({ status: "ABANDONED", ...excluded });
    const original = structuredClone(read());
    await reserveRecovery();
    assert.deepEqual(await sweep(), { abandoned: 0, requeued: 0 });
    assert.deepEqual(read(), original);
  }
});

test("never-started reservations retain their expiry behavior without marking", async () => {
  const unstarted = { status: "CREATED", startedAt: null };
  for (const expired of [true, false]) {
    const reservationExpiresAt = new Date(now.getTime() + (expired ? 0 : 1));
    const { reserveRecovery, sweep, read } = setup({ ...unstarted, reservationExpiresAt });
    assert.deepEqual(await sweep(), { abandoned: 0, requeued: 0 });
    const result = await reserveRecovery();
    assert.equal(result.reservations, expired ? 1 : 0);
    assert.equal(read().attempt.status, expired ? "EXPIRED" : "CREATED");
    assert.equal(read().attemptUpdate?.failureCode, expired ? "RESERVATION_EXPIRED" : undefined);
    assert.equal(read().evaluation, null);
    assert.deepEqual(read().outbox, []);
  }
});
