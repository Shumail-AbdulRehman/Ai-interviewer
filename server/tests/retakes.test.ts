import assert from "node:assert/strict";
import { once } from "node:events";
import { test, type TestContext } from "node:test";
import express from "express";
import type { Prisma } from "../src/generated/prisma/client.js";
import type { InterviewAttemptStatus } from "../src/generated/prisma/enums.js";
import type { AuthRequest } from "../src/middlewares/auth.middleware.js";
import { createAttemptReportRouter } from "../src/routes/attemptReport.route.js";
import { createAttemptReportService, type AttemptReportDeps } from "../src/viva/results/teacherActions.js";

const now = new Date("2026-12-12T03:00:00Z");
const closesAt = "2026-12-14T12:00:00.000Z";
const assignmentId = "assignment";
const owner = "owner";
const originalDueAt = new Date("2026-12-13T03:00:00Z");
const participants = [
  { id: "ada", assignmentId, studentId: "student-1" },
  { id: "bilal", assignmentId, studentId: "student-2" },
  { id: "chen", assignmentId, studentId: "student-3" },
  { id: "foreign", assignmentId: "another-assignment", studentId: "student-1" },
  { id: "other-chen", assignmentId: "another-assignment", studentId: "student-3" },
];
const classroom = { id: "classroom", ownerId: owner };
type Attempt = {
  participantId: string;
  grantId?: string;
  status: InterviewAttemptStatus;
  reservationExpiresAt?: Date;
  slotConsumedAt?: Date;
  slotRefundedAt?: Date;
};
type Grant = {
  id: string;
  participantId: string;
  type: "ORIGINAL" | "RETAKE";
  opensAt: Date;
  closesAt: Date;
  slotStartsAt: Date | null;
  maxAttempts: number;
  createdById: string;
  reason: string | null;
  revokedAt: Date | null;
};

function grant(id: string, overrides: Partial<Grant> = {}): Grant {
  return {
    id, participantId: "ada", type: "RETAKE", opensAt: now, closesAt: originalDueAt,
    slotStartsAt: null, maxAttempts: 1, createdById: owner, reason: null, revokedAt: null, ...overrides,
  };
}

function fixture({
  attempts = [], initialGrants = [], membership = true, conflict = false, failAudit = false, dueAt = originalDueAt,
}: {
  attempts?: Attempt[];
  initialGrants?: Grant[];
  membership?: boolean;
  conflict?: boolean;
  failAudit?: boolean;
  dueAt?: Date;
} = {}) {
  const assignment = { id: assignmentId, classroom, dueAt };
  const grants = structuredClone(initialGrants);
  const audits: Prisma.AuditLogUncheckedCreateInput[] = [];
  let transactions = 0;
  const db = {
    async $transaction<T>(work: (tx: unknown) => Promise<T>, options: { isolationLevel: string }) {
      assert.equal(options.isolationLevel, "Serializable");
      transactions++;
      const pendingGrants = structuredClone(grants);
      const pendingAudits: typeof audits = [];
      const result = await work({
        assignment: {
          async findUnique({ where }: Prisma.AssignmentFindUniqueArgs) {
            return where.id === assignment.id ? assignment : null;
          },
        },
        assignmentParticipant: {
          async findMany({ where, select }: {
            where: { assignmentId: string; id: { in: string[] } };
            select: { grants: { where: { type: Grant["type"]; revokedAt: null; closesAt: { gt: Date } } } };
          }) {
            const eligible = select.grants.where;
            return participants.filter(row => row.assignmentId === where.assignmentId && where.id.in.includes(row.id))
              .map(row => ({
                ...row,
                grants: pendingGrants.filter(entry => entry.participantId === row.id && entry.type === eligible.type
                  && entry.revokedAt === eligible.revokedAt && entry.closesAt > eligible.closesAt.gt)
                  .toReversed().map(entry => ({
                    ...entry, attempts: attempts.filter(attempt => attempt.grantId === entry.id),
                  })),
              }));
          },
        },
        assignmentInterviewAttempt: {
          async findMany({ where }: { where: {
            participant: { studentId: { in: string[] } };
            OR: [{ status: { in: string[] } }, { status: string; reservationExpiresAt: { gt: Date } }];
          } }) {
            const [live, reserved] = where.OR;
            return attempts.flatMap(attempt => {
              const participant = participants.find(row => row.id === attempt.participantId);
              const active = live.status.in.includes(attempt.status) || (attempt.status === reserved.status
                && attempt.reservationExpiresAt && attempt.reservationExpiresAt > reserved.reservationExpiresAt.gt);
              return active && participant && where.participant.studentId.in.includes(participant.studentId)
                ? [{ participant }] : [];
            });
          },
        },
        interviewAccessGrant: {
          async createMany({ data }: { data: Omit<Grant, "id" | "revokedAt">[] }) {
            for (const row of data) pendingGrants.push({ ...row, id: `grant-${pendingGrants.length + 1}`, revokedAt: null });
            return { count: data.length };
          },
          async updateMany({ where, data }: {
            where: { id: { in: string[] }; opensAt?: { gt: Date } };
            data: Partial<Pick<Grant, "opensAt" | "closesAt" | "reason">>;
          }) {
            const matches = pendingGrants.filter(row => where.id.in.includes(row.id)
              && (!where.opensAt || row.opensAt > where.opensAt.gt));
            for (const row of matches) Object.assign(row, data);
            return { count: matches.length };
          },
        },
        auditLog: {
          async create({ data }: { data: Prisma.AuditLogUncheckedCreateInput }) {
            if (failAudit) throw new Error("audit unavailable");
            pendingAudits.push(data);
          },
        },
      });
      if (conflict && transactions === 1) throw Object.assign(new Error("write conflict"), { code: "P2034" });
      grants.splice(0, grants.length, ...pendingGrants);
      audits.push(...pendingAudits);
      return result;
    },
  } as unknown as AttemptReportDeps["db"];
  const service = createAttemptReportService({
    db,
    now: () => now,
    async canTeach(classroomId, userId) {
      assert.equal(classroomId, classroom.id);
      assert.equal(userId, owner);
      return membership;
    },
  });
  return { service, grants, audits, transactions: () => transactions };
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
  app.set("env", "test");
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  return (body: unknown, { user = owner, path = `/viva-assignments/${assignmentId}/retakes` } = {}) =>
    fetch(`http://127.0.0.1:${address.port}/api${path}`, {
      method: "POST", headers: { "X-Test-User": user, "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
}

test("a teacher issues three immediate one-attempt grants and one audit before or after the assignment deadline", async t => {
  for (const dueAt of [originalDueAt, new Date(now.getTime() - 1)]) {
    const { service, grants, audits } = fixture({
      dueAt,
      attempts: [{ participantId: "ada", status: "COMPLETED" }],
      initialGrants: [grant("original", { type: "ORIGINAL", closesAt: dueAt })],
    });
    const participantIds = ["ada", "bilal", "chen"];
    const response = await (await serve(t, service))({ participantIds, closesAt, note: "Second chance" });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { granted: participantIds.map(participantId => ({ participantId, closesAt })), skipped: [] });
    assert.deepEqual(grants, [
      grant("original", { type: "ORIGINAL", closesAt: dueAt }),
      ...participantIds.map((participantId, index) => grant(`grant-${index + 2}`, {
        participantId, closesAt: new Date(closesAt), reason: "Second chance",
      })),
    ]);
    assert.deepEqual(audits, [{
      classroomId: classroom.id, actorId: owner, action: "VIVA_RETAKES_GRANTED",
      targetType: "ASSIGNMENT", targetId: assignmentId, metadata: { grantedCount: 3, skippedCount: 0, closesAt },
    }]);
  }
});

test("a repeated request moves the same unused retake deadline and deduplicates participant IDs", async t => {
  const { service, grants, audits } = fixture();
  const send = await serve(t, service);
  const first = await send({ participantIds: ["ada"], closesAt, note: "Extra time" });
  assert.equal(first.status, 200);
  await first.body?.cancel();
  const later = "2026-12-15T12:00:00.000Z";
  const second = await send({ participantIds: ["ada", "ada"], closesAt: "2026-12-15T17:00:00+05:00" });
  assert.equal(second.status, 200);
  assert.deepEqual(await second.json(), { granted: [{ participantId: "ada", closesAt: later }], skipped: [] });
  assert.deepEqual(grants, [grant("grant-1", { closesAt: new Date(later), reason: "Extra time" })]);
  assert.equal(audits.length, 2);
});

test("active interviews and out-of-assignment IDs are skipped while eligible students are granted", async t => {
  const { service, grants, audits } = fixture({ attempts: [
    { participantId: "ada", status: "IN_PROGRESS" },
    { participantId: "other-chen", status: "COMPLETING" },
  ] });
  const response = await (await serve(t, service))({ participantIds: ["ada", "foreign", "bilal", "chen", "unknown"], closesAt });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    granted: [{ participantId: "bilal", closesAt }],
    skipped: [
      { participantId: "ada", reason: "in_interview" },
      { participantId: "foreign", reason: "not_in_assignment" },
      { participantId: "chen", reason: "in_interview" },
      { participantId: "unknown", reason: "not_in_assignment" },
    ],
  });
  assert.deepEqual(grants, [grant("grant-1", { participantId: "bilal", closesAt: new Date(closesAt) })]);
  assert.deepEqual(audits[0].metadata, { grantedCount: 1, skippedCount: 4, closesAt });
});

test("live reservations are skipped and expired reservations leave a retake reusable", async t => {
  const { service, grants } = fixture({
    initialGrants: [grant("older", { participantId: "bilal" })],
    attempts: [
      { participantId: "ada", status: "CREATED", reservationExpiresAt: new Date(now.getTime() + 1) },
      { participantId: "bilal", grantId: "older", status: "CREATED", reservationExpiresAt: now },
    ],
  });
  const response = await (await serve(t, service))({ participantIds: ["ada", "bilal"], closesAt });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    granted: [{ participantId: "bilal", closesAt }], skipped: [{ participantId: "ada", reason: "in_interview" }],
  });
  assert.deepEqual(grants, [grant("older", { participantId: "bilal", closesAt: new Date(closesAt) })]);
});

test("expired, revoked and consumed retakes remain as history when a new grant is issued", async t => {
  const initialGrants = [
    grant("expired", { closesAt: now }),
    grant("revoked", { revokedAt: now }),
    grant("used"),
  ];
  const { service, grants } = fixture({
    initialGrants, attempts: [{ participantId: "ada", grantId: "used", status: "COMPLETED", slotConsumedAt: now }],
  });
  const response = await (await serve(t, service))({ participantIds: ["ada"], closesAt });
  assert.equal(response.status, 200);
  await response.body?.cancel();
  assert.deepEqual(grants, [...initialGrants, grant("grant-4", { closesAt: new Date(closesAt) })]);
});

test("an unused future legacy retake opens immediately and retains its slot timestamp", async t => {
  const legacy = grant("legacy", { opensAt: new Date("2026-12-13T02:55:00Z"), slotStartsAt: originalDueAt });
  const { service, grants } = fixture({ initialGrants: [legacy] });
  const response = await (await serve(t, service))({ participantIds: ["ada"], closesAt, note: "New deadline" });
  assert.equal(response.status, 200);
  await response.body?.cancel();
  assert.deepEqual(grants, [{ ...legacy, opensAt: now, closesAt: new Date(closesAt), reason: "New deadline" }]);
});

test("retakes require authentication, teacher role, assignment ownership and active teacher membership", async t => {
  const body = { participantIds: ["ada"], closesAt };
  const { service, grants, audits } = fixture();
  const send = await serve(t, service);
  for (const [user, status] of [["", 401], ["student", 403], ["other-teacher", 403]] as const) {
    assert.equal((await send(body, { user })).status, status);
  }
  assert.equal((await send(body, { path: "/viva-assignments/missing/retakes" })).status, 404);
  const withoutMembership = fixture({ membership: false });
  assert.equal((await (await serve(t, withoutMembership.service))(body)).status, 403);
  assert.deepEqual([...grants, ...audits, ...withoutMembership.grants, ...withoutMembership.audits], []);
});

test("invalid deadline, note, and participant counts return 400 without writes", async t => {
  const { service, grants, audits } = fixture();
  const send = await serve(t, service);
  const body = { participantIds: ["ada"], closesAt };
  const maxDeadline = now.getTime() + 60 * 24 * 60 * 60 * 1000;
  for (const invalid of [
    { closesAt: new Date(now.getTime() - 1).toISOString() }, { closesAt: now.toISOString() },
    { closesAt: new Date(maxDeadline + 1).toISOString() }, { closesAt: "tomorrow" },
    { note: "x".repeat(501) }, { participantIds: [] }, { participantIds: Array(201).fill("ada") },
  ]) {
    const response = await send({ ...body, ...invalid });
    assert.equal(response.status, 400, JSON.stringify(invalid));
    assert.equal((await response.json()).code, "VALIDATION_ERROR");
  }
  assert.deepEqual([...grants, ...audits], []);
  const response = await send({ participantIds: Array(200).fill("ada"), closesAt: new Date(maxDeadline).toISOString(), note: "x".repeat(500) });
  assert.equal(response.status, 200);
  await response.body?.cancel();
  assert.equal(grants.length, 1);
});

test("an all-skipped request still writes one audit with zero grants", async t => {
  const { service, grants, audits } = fixture();
  const response = await (await serve(t, service))({ participantIds: ["foreign"], closesAt });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { granted: [], skipped: [{ participantId: "foreign", reason: "not_in_assignment" }] });
  assert.deepEqual(grants, []);
  assert.equal(audits.length, 1);
  assert.deepEqual(audits[0].metadata, { grantedCount: 0, skippedCount: 1, closesAt });
});

test("serialization retry commits one grant and one audit and an audit failure rolls back the grant", async t => {
  const retried = fixture({ conflict: true });
  const failed = fixture({ failAudit: true });
  const body = { participantIds: ["ada"], closesAt };
  const response = await (await serve(t, retried.service))(body);
  assert.equal(response.status, 200);
  await response.body?.cancel();
  assert.equal(retried.transactions(), 2);
  assert.equal(retried.grants.length, 1);
  assert.equal(retried.audits.length, 1);
  const failure = await (await serve(t, failed.service))(body);
  assert.equal(failure.status, 500);
  await failure.body?.cancel();
  assert.deepEqual([...failed.grants, ...failed.audits], []);
});

test("the old new-slot route is absent", async t => {
  const response = await (await serve(t, fixture().service))({}, { path: "/viva-participants/ada/new-slot" });
  assert.equal(response.status, 404);
  await response.body?.cancel();
});
