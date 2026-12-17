import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import express from "express";
import type { Prisma } from "../src/generated/prisma/client.js";
import type { AuthRequest } from "../src/middlewares/auth.middleware.js";
import { createAttemptReportRouter } from "../src/routes/attemptReport.route.js";
import { studentReportSchema } from "../src/viva/contracts/dto.js";
import { VIVA_MARK_EVENT } from "../src/viva/queues.js";
import { createAttemptReportService, type AttemptReportDeps } from "../src/viva/results/teacherActions.js";

const now = new Date("2026-12-11T03:00:00Z");
const attempt = { attemptId: "attempt-1", userId: "owner" };

function fixture({
  status = "READY", membership = true, compareAndSetMiss = false,
}: {
  status?: "READY" | "FAILED";
  membership?: boolean;
  compareAndSetMiss?: boolean;
} = {}) {
  const classroom = { id: "class-1", ownerId: "owner" };
  const evaluation = {
    status, aiScore: { toNumber: () => 4.5 }, teacherScore: null, teacherScoreReason: null, teacherScoredAt: null,
    teacherScoredById: null, needsReview: true, reviewReasons: ["low_confidence"], reviewResolvedAt: null,
    reviewResolvedById: null, scoreStatus: "SCORED", generation: 3, retryCount: 3, processingLeaseUntil: now,
    failureCode: "FAILED", failureReason: "Marker error", evaluatedAt: now, result: null,
  };
  const outbox: Prisma.EvaluationOutboxUncheckedCreateInput[] = [];
  const audits: Prisma.AuditLogUncheckedCreateInput[] = [];
  const row = { id: "participant-1", assignment: { classroom }, assignmentId: "assignment-1" };
  const interviewEvaluation = {
    async findUnique() {
      return { ...evaluation };
    },
    async updateMany({ where, data }: { where: Prisma.InterviewEvaluationWhereInput; data: Prisma.InterviewEvaluationUpdateManyMutationInput }) {
      assert.equal(where.attemptId, attempt.attemptId);
      if ((where.status !== undefined && (where.status !== evaluation.status || compareAndSetMiss))
        || (where.reviewResolvedAt === null && evaluation.reviewResolvedAt !== null)) return { count: 0 };
      if (where.generation !== undefined) assert.equal(where.generation, evaluation.generation);
      if (where.needsReview !== undefined) assert.equal(where.needsReview, evaluation.needsReview);
      Object.assign(evaluation, data);
      return { count: 1 };
    },
  };
  const tx = {
    interviewEvaluation,
    evaluationOutbox: {
      async create({ data }: { data: Prisma.EvaluationOutboxUncheckedCreateInput }) { outbox.push(data); },
    },
    auditLog: {
      async create({ data }: { data: Prisma.AuditLogUncheckedCreateInput }) { audits.push(data); },
    },
  };
  let transactions = 0;
  const db = {
    ...tx,
    assignmentInterviewAttempt: {
      async findUnique() {
        return {
          id: attempt.attemptId, status: "COMPLETED", evaluation, messages: [],
          participant: { ...row, student: { fullName: "Hamza Raza", email: "hamza@example.test" } },
          startedAt: now, endedAt: now, assignmentSnapshot: null,
        };
      },
    },
    async $transaction<T>(work: (client: typeof tx) => Promise<T>) {
      transactions++;
      return work(tx);
    },
  } as unknown as AttemptReportDeps["db"];
  const service = createAttemptReportService({
    db, now: () => now,
    async canTeach(classroomId, userId) {
      assert.equal(classroomId, classroom.id);
      assert.equal(userId, classroom.ownerId);
      return membership;
    },
  });
  return { service, evaluation, outbox, audits, transactions: () => transactions };
}

async function serve(t: TestContext, service: ReturnType<typeof fixture>["service"]) {
  const app = express();
  app.use(express.json());
  app.use("/api", createAttemptReportRouter({
    service,
    auth(req: AuthRequest, _res, next) {
      const id = req.get("X-Test-User");
      if (id) req.user = { id, accountRole: id === "student" ? "STUDENT" : "TEACHER", onboardingRequired: false };
      next();
    },
  }));
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  return (path: string, { method = "GET", user = "owner", body }: { method?: string; user?: string; body?: unknown } = {}) =>
    fetch(`${base}${path}`, {
      method, headers: { "X-Test-User": user, "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
}

const attemptPath = `/viva-attempts/${attempt.attemptId}`;

test("score route rejects 7.3, 11 and a short reason, and saves a valid override with an audit and original AI score", async t => {
  const { service, evaluation, audits, transactions } = fixture();
  const request = await serve(t, service);
  for (const body of [{ score: 7.3, reason: "In class" }, { score: 11, reason: "In class" }, { score: 7.5, reason: " a " }]) {
    const response = await request(`${attemptPath}/score`, { method: "POST", body });
    assert.equal(response.status, 422);
    assert.equal((await response.json()).code, "VALIDATION_ERROR");
  }
  assert.equal(transactions(), 0);

  const response = await request(`${attemptPath}/score`, { method: "POST", body: { score: 7.5, reason: " In class " } });
  assert.equal(response.status, 204);
  assert.equal(evaluation.aiScore.toNumber(), 4.5);
  assert.equal(evaluation.teacherScore, 7.5);
  assert.equal(evaluation.teacherScoreReason, "In class");
  assert.equal(evaluation.teacherScoredAt, now);
  assert.equal(evaluation.teacherScoredById, "owner");
  assert.deepEqual(audits, [{
    classroomId: "class-1", actorId: "owner", action: "VIVA_SCORE_OVERRIDDEN",
    targetType: "ASSIGNMENT_INTERVIEW_ATTEMPT", targetId: attempt.attemptId, metadata: { score: 7.5, reason: "In class" },
  }]);
  assert.equal(transactions(), 1);
});

test("report and review routes require the classroom owner and keep the review reason after resolving", async t => {
  const { service, evaluation } = fixture();
  const request = await serve(t, service);
  assert.equal((await request(`${attemptPath}/report`, { user: "" })).status, 401);
  for (const user of ["student", "other-teacher"]) {
    assert.equal((await request(`${attemptPath}/report`, { user })).status, 403);
    assert.equal((await request(`${attemptPath}/review/resolve`, { method: "POST", user })).status, 403);
  }
  await assert.rejects(fixture({ membership: false }).service.getReport(attempt), { code: "FORBIDDEN" });
  const initial = await request(`${attemptPath}/report`);
  assert.equal(studentReportSchema.parse(await initial.json()).needsReview, true);

  for (let requestNumber = 0; requestNumber < 2; requestNumber++) {
    assert.equal((await request(`${attemptPath}/review/resolve`, { method: "POST" })).status, 204);
  }
  assert.equal(evaluation.reviewResolvedAt, now);
  assert.equal(evaluation.reviewResolvedById, "owner");
  const resolved = studentReportSchema.parse(await (await request(`${attemptPath}/report`)).json());
  assert.equal(resolved.needsReview, false);
  assert.deepEqual(resolved.reviewReasons, ["low_confidence"]);
});

test("the retake report loads earlier interviews and the original stays addressable by attempt ID", async t => {
  const original = {
    id: "attempt-1", attemptNumber: 1, status: "COMPLETED",
    startedAt: new Date("2026-12-10T03:00:00Z"), endedAt: new Date("2026-12-10T03:05:00Z"),
    evaluation: { status: "READY", aiScore: { toNumber: () => 4.5 }, teacherScore: { toNumber: () => 7.5 } },
  };
  const retake = {
    ...original, id: "attempt-2", attemptNumber: 2, startedAt: now, endedAt: new Date("2026-12-11T03:05:00Z"),
    evaluation: { status: "READY", aiScore: { toNumber: () => 6 }, teacherScore: null },
  };
  const attempts = [original, retake];
  const db = {
    assignmentInterviewAttempt: {
      async findUnique({ where, select }: {
        where: Prisma.AssignmentInterviewAttemptWhereUniqueInput;
        select: Prisma.AssignmentInterviewAttemptSelect;
      }) {
        const selected = attempts.find(row => row.id === where.id);
        if (!selected) return null;
        if (!select.messages) return { participant: { assignment: { classroom: { id: "class-1", ownerId: "owner" } } } };

        assert.equal(select.attemptNumber, true);
        assert.deepEqual(select.participant && typeof select.participant === "object" && select.participant.select?.attempts, {
          select: {
            id: true, attemptNumber: true, status: true, startedAt: true, endedAt: true,
            evaluation: { select: { status: true, aiScore: true, teacherScore: true } },
          },
        });
        return {
          ...selected, assignmentSnapshot: null, messages: [],
          evaluation: {
            ...selected.evaluation, teacherScoreReason: null, scoreStatus: "SCORED", needsReview: false,
            reviewResolvedAt: null, reviewReasons: [], result: null,
          },
          participant: { id: "participant-1", assignmentId: "assignment-1", student: { fullName: "Hamza Raza", email: "hamza@example.test" }, attempts },
        };
      },
    },
  } as unknown as AttemptReportDeps["db"];
  const request = await serve(t, createAttemptReportService({ db, now: () => now, canTeach: async () => true }));
  const response = await request(`/viva-attempts/${retake.id}/report`);
  assert.equal(response.status, 200);
  const report = studentReportSchema.parse(await response.json());
  assert.equal(report.attempt.id, retake.id);
  assert.equal(report.aiScore, 6);
  assert.deepEqual(report.earlierAttempts, [{ attemptId: original.id, takenAt: original.startedAt.toISOString(), score: 7.5 }]);

  const originalResponse = await request(`${attemptPath}/report`);
  assert.equal(originalResponse.status, 200);
  const originalReport = studentReportSchema.parse(await originalResponse.json());
  assert.equal(originalReport.attempt.id, original.id);
  assert.equal(originalReport.teacherScore, 7.5);
  assert.deepEqual(originalReport.earlierAttempts, []);
});

test("mark retry resets FAILED and enqueues exactly one new generation, including on a repeated request", async t => {
  const { service, evaluation, outbox, transactions } = fixture({ status: "FAILED" });
  const request = await serve(t, service);
  const send = () => request(`${attemptPath}/mark/retry`, { method: "POST" });
  assert.equal((await send()).status, 204);
  assert.equal(evaluation.generation, 4);
  assert.equal(evaluation.status, "QUEUED");
  assert.equal(evaluation.retryCount, 0);
  assert.equal(evaluation.processingLeaseUntil, null);
  assert.equal(evaluation.failureCode, null);
  assert.equal(evaluation.failureReason, null);
  assert.equal(evaluation.evaluatedAt, null);
  assert.equal(transactions(), 1);
  assert.equal((await send()).status, 409);
  assert.deepEqual(outbox, [{ attemptId: attempt.attemptId, generation: 4, eventType: VIVA_MARK_EVENT }]);
});

test("mark retry maps READY and a concurrent change out of FAILED to NOT_FAILED without enqueuing", async t => {
  const ready = fixture();
  const response = await (await serve(t, ready.service))(`${attemptPath}/mark/retry`, { method: "POST" });
  assert.equal(response.status, 409);
  assert.equal((await response.json()).code, "NOT_FAILED");
  assert.deepEqual(ready.outbox, []);

  const changed = fixture({ status: "FAILED", compareAndSetMiss: true });
  await assert.rejects(changed.service.retryMarking(attempt), { code: "NOT_FAILED" });
  assert.deepEqual(changed.outbox, []);
});
