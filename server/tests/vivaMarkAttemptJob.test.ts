import assert from "node:assert/strict";
import test from "node:test";
import type { SendOptions } from "pg-boss";
import type { Prisma } from "../src/generated/prisma/client.js";
import { createEvaluationOutboxDispatcher, EVALUATION_QUEUE } from "../src/jobs/outboxDispatcher.js";
import { markAttemptJob, markAttemptRetryOptions, type MarkAttemptJobDeps } from "../src/viva/jobs/markAttemptJob.js";
import { sweepAbandoned, type SweepAbandonedDeps } from "../src/viva/jobs/sweepAbandoned.js";
import { VIVA_MARK_EVENT, VIVA_MARK_QUEUE } from "../src/viva/queues.js";

const now = new Date("2026-12-11T12:00:00Z");
const payload = { attemptId: "attempt", generation: 3 };
type Evaluation = NonNullable<Awaited<ReturnType<MarkAttemptJobDeps["db"]["interviewEvaluation"]["findUnique"]>>>;

function setupJob(status: Evaluation["status"] = "QUEUED") {
  const evaluation = { status, generation: payload.generation, retryCount: 0, failureCode: null as string | null };
  const db: MarkAttemptJobDeps["db"] = {
    interviewEvaluation: {
      async findUnique() { return { ...evaluation }; },
      async updateMany({ where, data }) {
        if (where?.attemptId !== payload.attemptId || where.generation !== evaluation.generation
          || where.status !== evaluation.status || where.retryCount !== evaluation.retryCount) return { count: 0 };
        if (typeof data.status === "string") evaluation.status = data.status;
        if (typeof data.retryCount === "object") evaluation.retryCount += data.retryCount.increment ?? 0;
        if (typeof data.failureCode === "string" || data.failureCode === null) evaluation.failureCode = data.failureCode;
        return { count: 1 };
      },
    },
  };
  return { evaluation, run: (mark: MarkAttemptJobDeps["mark"]) => markAttemptJob({ db, mark }) };
}

test("stale generations and READY evaluations skip without invoking marking", async () => {
  const neverMark = async () => assert.fail("marking should be skipped");
  const stale = setupJob();
  assert.equal(await stale.run(neverMark)({ ...payload, generation: 2 }), "skipped");
  assert.equal(stale.evaluation.status, "QUEUED");
  const ready = setupJob("READY");
  assert.equal(await ready.run(neverMark)(payload), "skipped");
  assert.equal(ready.evaluation.status, "READY");
});

test("failures one and two rethrow; failure three is safe, visible, and terminal", async () => {
  const { evaluation, run } = setupJob();
  const handle = run(async data => {
    assert.deepEqual(data, payload);
    assert.equal(evaluation.status, "PROCESSING");
    throw new Error("provider response with private details");
  });
  for (const retry of [1, 2]) {
    await assert.rejects(handle(payload), { message: "MARKING_FAILED" });
    assert.equal(evaluation.retryCount, retry);
    assert.equal(evaluation.status, "QUEUED");
    assert.equal(evaluation.failureCode, null);
  }
  assert.equal(await handle(payload), "failed");
  assert.equal(evaluation.retryCount, 3);
  assert.equal(evaluation.status, "FAILED");
  assert.equal(evaluation.failureCode, "MARKING_FAILED");
  assert.equal(await handle(payload), "skipped");
});

test("parallel deliveries call the marker once", async () => {
  const { evaluation, run } = setupJob();
  let calls = 0;
  const handle = run(async () => {
    calls += 1;
    assert.equal(evaluation.status, "PROCESSING");
    evaluation.status = "READY";
    return "ready";
  });
  assert.deepEqual(await Promise.all([handle(payload), handle(payload)]), ["ready", "skipped"]);
  assert.equal(calls, 1);
});

test("the dispatcher routes Viva and legacy outbox rows with the appropriate options", async () => {
  const rows = [
    { id: "viva-row", ...payload, eventType: VIVA_MARK_EVENT },
    { id: "legacy-row", attemptId: "legacy", generation: 1, eventType: "EVALUATE_ATTEMPT" },
  ];
  const jobs: { queue: string; data?: object | null; options?: SendOptions }[] = [];
  const updates: Prisma.EvaluationOutboxUpdateManyArgs[] = [];
  const dispatch = createEvaluationOutboxDispatcher({
    db: {
      $queryRaw: (async (query: TemplateStringsArray) => {
        assert.match(query.join("?"), /RETURNING.*"eventType"/);
        return rows;
      }) as Parameters<typeof createEvaluationOutboxDispatcher>[0]["db"]["$queryRaw"],
      evaluationOutbox: {
        async updateMany(update) {
          updates.push(update);
          return { count: 1 };
        },
      },
    },
    boss: {
      async send(queue: string | object, data?: object | null, options?: SendOptions) {
        assert.equal(typeof queue, "string");
        jobs.push({ queue: queue as string, data, options });
        return "job-id";
      },
    },
    now: () => now,
  });
  assert.equal(await dispatch(), 2);
  assert.deepEqual(jobs, [
    { queue: VIVA_MARK_QUEUE, data: payload, options: markAttemptRetryOptions },
    { queue: EVALUATION_QUEUE, data: { attemptId: "legacy", generation: 1 }, options: undefined },
  ]);
  assert.deepEqual(updates, rows.map(({ id }) => ({
    where: { id, dispatchedAt: null }, data: { dispatchedAt: now, retryAt: null },
  })));
});

test("the sweep honours the resume and finish deadlines and recovers only old evaluations with no job", async () => {
  const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
  const attempts = [
    { id: "disconnected", resumeUntil: minutesAgo(2), finishBy: minutesAgo(-1), live: false, viva: true },
    { id: "deadline-passed", resumeUntil: null, finishBy: minutesAgo(2), live: true, viva: true },
    { id: "can-resume", resumeUntil: minutesAgo(-1), finishBy: minutesAgo(-2), live: false, viva: true },
    { id: "still-active", resumeUntil: minutesAgo(2), finishBy: minutesAgo(1), live: true, viva: true },
    { id: "legacy", resumeUntil: minutesAgo(2), finishBy: minutesAgo(2), live: false, viva: false },
    { id: "just-expired", resumeUntil: minutesAgo(0), finishBy: minutesAgo(-1), live: false, viva: true },
    { id: "reconnected", resumeUntil: minutesAgo(2), finishBy: minutesAgo(-1), live: false, viva: true },
  ];
  type Attempt = typeof attempts[number];
  const matchesDeadline = (attempt: Attempt, where: Prisma.AssignmentInterviewAttemptWhereInput) => {
    const [stranded, active] = where.OR!;
    assert.deepEqual(stranded, { status: "ABANDONED" });
    assert.equal(active.status, "IN_PROGRESS");
    const [resume, hard] = active.OR!;
    assert.deepEqual(resume.OR, [
      { activeSocketId: null }, { socketLeaseExpiresAt: null }, { socketLeaseExpiresAt: { lte: now } },
    ]);
    return (!attempt.live && attempt.resumeUntil !== null
      && attempt.resumeUntil <= (resume.resumeUntil as { lte: Date }).lte)
      || attempt.finishBy <= (hard.finishBy as { lte: Date }).lte;
  };
  const evaluations = [
    { attemptId: "stuck-processing", generation: 4, status: "PROCESSING", updatedAt: minutesAgo(11) },
    { attemptId: "stuck-queued", generation: 8, status: "QUEUED", updatedAt: minutesAgo(11) },
    { attemptId: "recent", generation: 2, status: "PROCESSING", updatedAt: minutesAgo(9) },
    { attemptId: "boundary", generation: 2, status: "QUEUED", updatedAt: minutesAgo(10) },
    { attemptId: "has-job", generation: 4, status: "PROCESSING", updatedAt: minutesAgo(11) },
    { attemptId: "pending", generation: 2, status: "QUEUED", updatedAt: minutesAgo(11) },
    { attemptId: "changed", generation: 5, status: "PROCESSING", updatedAt: minutesAgo(11) },
  ];
  const finished: string[] = [];
  const requeued: string[] = [];
  const outbox: Prisma.EvaluationOutboxUncheckedCreateInput[] = [];
  const lookups: unknown[] = [];
  const db = {
    assignmentInterviewAttempt: {
      async findMany({ where }: Prisma.AssignmentInterviewAttemptFindManyArgs) {
        assert.deepEqual(where?.participant, { assignment: { prepareStatus: "READY" } });
        assert.deepEqual(where?.startedAt, { not: null });
        assert.equal(where?.evaluation, null);
        assert.deepEqual(where?.outboxEvents, { none: {} });
        const eligible = attempts.filter(attempt => attempt.viva && matchesDeadline(attempt, where!));
        attempts.find(attempt => attempt.id === "reconnected")!.live = true;
        return eligible.map(({ id }) => ({ id }));
      },
    },
    interviewEvaluation: {
      async findMany({ where }: Prisma.InterviewEvaluationFindManyArgs) {
        assert.deepEqual(where?.status, { in: ["QUEUED", "PROCESSING"] });
        assert.deepEqual(where?.attempt, {
          participant: { assignment: { prepareStatus: "READY" } },
          status: { in: ["COMPLETED", "TECHNICAL_FAILURE"] },
        });
        return evaluations.filter(item => item.updatedAt < (where?.updatedAt as { lt: Date }).lt);
      },
    },
    evaluationOutbox: {
      async findUnique({ where }: Prisma.EvaluationOutboxFindUniqueArgs) {
        const key = where.attemptId_generation_eventType!;
        assert.equal(key.eventType, VIVA_MARK_EVENT);
        if (key.attemptId === "stuck-queued") return null;
        return { dispatchedAt: key.attemptId === "pending" ? null : minutesAgo(11) };
      },
    },
    async $transaction(run: (tx: unknown) => Promise<unknown>) {
      return run({
        assignmentInterviewAttempt: {
          async findUnique() { return { participantId: "participant", status: "IN_PROGRESS" }; },
          async updateMany({ where, data }: Prisma.AssignmentInterviewAttemptUpdateManyArgs) {
            const attempt = attempts.find(item => item.id === where?.id)!;
            assert.equal(where?.status, "IN_PROGRESS");
            if (!matchesDeadline(attempt, where!)) return { count: 0 };
            assert.equal(data.status, "COMPLETED");
            finished.push(attempt.id);
            return { count: 1 };
          },
        },
        assignmentParticipant: {
          async update() {},
          async updateMany() {},
        },
        interviewEvaluation: {
          async upsert() { return { generation: 1 }; },
          async updateMany({ where, data }: Prisma.InterviewEvaluationUpdateManyArgs) {
            const evaluation = evaluations.find(item => item.attemptId === where?.attemptId)!;
            assert.deepEqual(where, evaluation);
            if (evaluation.attemptId === "changed") return { count: 0 };
            assert.deepEqual(data, { status: "QUEUED", generation: { increment: 1 }, processingLeaseUntil: null });
            requeued.push(evaluation.attemptId);
            return { count: 1 };
          },
        },
        evaluationOutbox: {
          async create({ data }: { data: Prisma.EvaluationOutboxUncheckedCreateInput }) { outbox.push(data); },
        },
      });
    },
  } as unknown as SweepAbandonedDeps["db"];
  const boss = {
    async findJobs(queue: string, options: { data: { attemptId: string; generation: number } }) {
      assert.equal(queue, VIVA_MARK_QUEUE);
      lookups.push(options.data);
      if (options.data.attemptId === "has-job") return [{ state: "active" }];
      return [{ state: "failed" }];
    },
  } as SweepAbandonedDeps["boss"];

  assert.deepEqual(await sweepAbandoned({ db, boss })({ now }), { abandoned: 3, requeued: 2 });
  assert.deepEqual(finished, ["disconnected", "deadline-passed", "just-expired"]);
  assert.deepEqual(requeued, ["stuck-processing", "stuck-queued"]);
  assert.deepEqual(lookups, [
    { attemptId: "stuck-processing", generation: 4 },
    { attemptId: "stuck-queued", generation: 8 },
    { attemptId: "has-job", generation: 4 },
    { attemptId: "changed", generation: 5 },
  ]);
  assert.deepEqual(outbox, [
    ...finished.map(attemptId => ({ attemptId, generation: 1, eventType: VIVA_MARK_EVENT })),
    { attemptId: "stuck-processing", generation: 5, eventType: VIVA_MARK_EVENT },
    { attemptId: "stuck-queued", generation: 9, eventType: VIVA_MARK_EVENT },
  ]);
});
