import assert from "node:assert/strict";
import { test } from "node:test";
import { classViewSchema, studentReportSchema, teacherHomeSchema } from "../src/viva/contracts/dto.js";
import { buildClassView, type TeacherAssignmentRow, type TeacherParticipantRow } from "../src/viva/results/classView.js";
import { buildStudentReport, type StudentReportRow } from "../src/viva/results/studentReport.js";
import { buildTeacherHome, createTeacherResultsService, type TeacherResultsDeps } from "../src/viva/results/teacherHome.js";
import { buildMarkingResult, buildTopicGuide } from "./vivaFixtures.js";

const opensAt = new Date("2026-12-11T09:00:00Z");
const deadline = new Date("2026-12-12T13:45:00Z");
const retakeDeadline = new Date("2026-12-14T18:30:00Z");
const now = new Date("2026-12-12T13:00:00Z");

type Grant = TeacherParticipantRow["grants"][number];
type Attempt = Grant["attempts"][number];

function attempt(attemptNumber: number, overrides: Partial<Attempt> = {}): Attempt {
  const startedAt = new Date(`2026-12-11T${10 + attemptNumber}:00:00Z`);
  return {
    id: `attempt-${attemptNumber}`, attemptNumber, status: "COMPLETED", startedAt,
    endedAt: new Date(startedAt.getTime() + 300_000), reservationExpiresAt: null,
    slotConsumedAt: startedAt, slotRefundedAt: null,
    evaluation: { status: "READY", aiScore: 6, teacherScore: null, needsReview: false, reviewResolvedAt: null, result: buildMarkingResult() },
    ...overrides,
  };
}

function grant(attempts: Attempt[] = [], overrides: Partial<Grant> = {}): Grant {
  return {
    id: "original", type: "ORIGINAL", createdAt: opensAt, opensAt, closesAt: deadline,
    revokedAt: null, slotStartsAt: null, maxAttempts: 1, attempts, ...overrides,
  };
}

function retake(attempts: Attempt[] = [], overrides: Partial<Grant> = {}): Grant {
  return grant(attempts, { id: "retake", type: "RETAKE", createdAt: now, opensAt: now, closesAt: retakeDeadline, ...overrides });
}

function participant(id: string, ...grants: Grant[]): TeacherParticipantRow {
  return { id, grants, student: { fullName: id, email: `${id}@example.test` } };
}

function assignment(...participants: TeacherParticipantRow[]): TeacherAssignmentRow {
  return {
    id: "hash-tables", title: "Hash tables", classroomId: "cs", dueAt: deadline,
    interviewFrom: opensAt, interviewTo: deadline, status: "PUBLISHED", prepareStatus: "READY",
    guide: buildTopicGuide(), participants,
  };
}

test("projects all eight class statuses at the relevant interview or grant state", () => {
  const marked = attempt(1);
  const withEvaluation = (status: "READY" | "QUEUED" | "FAILED", teacherScore: number | null = null) =>
    attempt(1, { evaluation: { ...marked.evaluation!, status, teacherScore } });
  const view = classViewSchema.parse(buildClassView(assignment(
    participant("marked", grant([marked])),
    participant("edited", grant([withEvaluation("READY", 0)])),
    participant("marking", grant([withEvaluation("QUEUED")])),
    participant("marking_failed", grant([withEvaluation("FAILED")])),
    participant("in_interview", grant([attempt(1, { status: "IN_PROGRESS", endedAt: null, evaluation: null })])),
    participant("not_taken", grant()),
    participant("retake_open", grant([marked]), retake()),
  ), now));
  for (const row of view.students) assert.equal(row.status, row.participantId);
  const retakeRow = view.students.find(row => row.status === "retake_open");
  assert.equal(retakeRow?.retakeClosesAt, retakeDeadline.toISOString());
  assert.equal(retakeRow?.takenAt, marked.startedAt?.toISOString());
  assert.equal(retakeRow?.attemptId, marked.id);
  assert.equal(retakeRow?.score, 6);
  assert.equal(buildClassView(assignment(participant("Ada", grant())), deadline).students[0].status, "missed_deadline");
});

test("legacy slots close at their own cutoff and only usable retakes suppress a missed deadline", () => {
  const closesAt = new Date("2026-12-12T12:00:00Z");
  const slot = grant([], { slotStartsAt: opensAt, closesAt });
  assert.equal(buildClassView(assignment(participant("Ada", slot)), new Date(closesAt.getTime() - 1)).students[0].status, "not_taken");
  assert.equal(buildClassView(assignment(participant("Ada", slot)), closesAt).students[0].status, "missed_deadline");

  const expired = attempt(1, { status: "EXPIRED", startedAt: null, endedAt: null, slotConsumedAt: null, evaluation: null });
  const consumed = { ...expired, slotConsumedAt: now };
  for (const unavailable of [retake([consumed]), retake([], { revokedAt: now }), retake([], { opensAt: retakeDeadline })]) {
    assert.equal(buildClassView(assignment(participant("Ada", slot, unavailable)), deadline).students[0].status, "missed_deadline");
  }
  const open = assignment(participant("Ada", slot, retake([expired])));
  assert.equal(buildClassView(open, deadline).students[0].status, "retake_open");
  assert.equal(buildClassView(open, retakeDeadline).students[0].status, "missed_deadline");
});

test("uses only the latest ready attempt for the mark, topic distribution, histogram, median and duration", () => {
  const first = attempt(1);
  first.evaluation!.teacherScore = 9;
  first.evaluation!.needsReview = true;
  const second = attempt(2);
  second.evaluation!.aiScore = 3.5;
  second.evaluation!.result = buildMarkingResult();
  second.evaluation!.result.topics[0].points[0].correctedLater = false;
  second.endedAt = new Date(second.startedAt!.getTime() + 420_000);
  const third = attempt(3, { evaluation: { ...first.evaluation!, status: "PROCESSING" } });
  const view = buildClassView(assignment(participant("Ada", retake([third], { id: "retake-2" }), retake([second]), grant([first]))), now);
  const [student] = view.students;
  assert.equal(student.attemptId, second.id);
  assert.equal(student.markingAttemptId, third.id);
  assert.equal(student.status, "marking");
  assert.equal(student.takenAt, second.startedAt?.toISOString());
  assert.equal(student.score, 3.5);
  assert.equal(student.needsReview, false);
  assert.equal(view.distribution[3], 1);
  assert.equal(view.distribution.reduce((sum, count) => sum + count, 0), 1);
  assert.equal(view.median, 3.5);
  assert.equal(view.header.belowFive, 1);
  assert.equal(view.avgDurationSec, 420);
  assert.equal(view.topics[0].id, "tombstones");
  assert.equal(view.topics[0].notUnderstood, 1);
  assert.equal(view.topics[0].understood, 0);
  assert.equal(student.topicVerdicts[0], "not");

  const reportRow = {
    ...second, assignmentSnapshot: null, messages: [],
    participant: { id: "ada", assignmentId: "hash-tables", student: { fullName: "Ada", email: "ada@example.test" }, attempts: [first, second, third] },
    evaluation: {
      status: "READY", aiScore: { toNumber: () => 3.5 }, teacherScore: null, teacherScoreReason: null,
      scoreStatus: "SCORED", needsReview: false, reviewResolvedAt: null, reviewReasons: [], result: null,
    },
  } satisfies StudentReportRow;
  const report = studentReportSchema.parse(buildStudentReport(reportRow));
  assert.equal(report.attempt.id, second.id);
  assert.deepEqual(report.earlierAttempts, [{ attemptId: first.id, takenAt: first.startedAt?.toISOString(), score: 9 }]);
  const historicalReport = buildStudentReport({
    ...reportRow, id: first.id, attemptNumber: 1, startedAt: first.startedAt, endedAt: first.endedAt,
    evaluation: { ...reportRow.evaluation, aiScore: { toNumber: () => 6 }, teacherScore: { toNumber: () => 9 } },
  });
  assert.equal(historicalReport.attempt.id, first.id);
  assert.equal(historicalReport.teacherScore, 9);
  assert.deepEqual(historicalReport.earlierAttempts, []);
});

test("a retake in progress or with failed marking keeps the counted report and review until a new mark is ready", () => {
  const original = attempt(1);
  original.evaluation!.needsReview = true;
  const failed = attempt(2, { evaluation: { ...original.evaluation!, status: "FAILED" } });
  const live = { ...failed, status: "IN_PROGRESS" as const, endedAt: null, evaluation: null };
  const active = assignment(participant("Ada", grant([original]), retake([live])));
  const liveView = buildClassView(active, now);
  assert.equal(liveView.students[0].status, "in_interview");
  assert.equal(liveView.students[0].attemptId, original.id);
  assert.equal(liveView.header.inInterview, 1);
  assert.equal(liveView.header.taken, 1);
  assert.equal(liveView.header.notTaken, 0);

  const completed = assignment(participant("Ada", grant([original]), retake([failed])));
  const [row] = buildClassView(completed, deadline).students;
  assert.equal(row.status, "marking_failed");
  assert.equal(row.attemptId, original.id);
  assert.equal(row.markingAttemptId, failed.id);
  assert.equal(row.needsReview, true);
  assert.deepEqual(buildTeacherHome([completed], deadline).attention.map(({ kind }) => kind), ["review", "marking_failed"]);
});

test("class and home share the exact deadline and progress counts", () => {
  const marked = attempt(1);
  marked.evaluation!.aiScore = 4.5;
  marked.evaluation!.needsReview = true;
  const row = assignment(
    participant("Ada", grant([marked])),
    participant("Bilal", grant([attempt(1, { status: "IN_PROGRESS", endedAt: null, evaluation: null })])),
    participant("Chen", grant()),
  );
  const { header } = classViewSchema.parse(buildClassView(row, now));
  const { deadline: cutoff, deadlinePassed, participants, taken, inInterview, notTaken, belowFive, toCheck, median, state } = header;
  assert.deepEqual({ cutoff, deadlinePassed, participants, taken, inInterview, notTaken, belowFive, toCheck, median, state }, {
    cutoff: deadline.toISOString(), deadlinePassed: false, participants: 3, taken: 1, inInterview: 1,
    notTaken: 1, belowFive: 1, toCheck: 1, median: 4.5, state: "open",
  });
  assert.deepEqual(teacherHomeSchema.parse(buildTeacherHome([row], now)).assignments, [header]);
  const closed = buildTeacherHome([row], deadline).assignments[0];
  assert.equal(closed.deadlinePassed, true);
  assert.equal(closed.state, "finished");
  assert.equal(closed.inInterview, 1);
});

test("teacher home groups students who missed the deadline in one item and excludes open retakes", () => {
  const row = assignment(participant("Ada", grant()), participant("Bilal", grant()), participant("Chen", grant(), retake()));
  assert.deepEqual(buildTeacherHome([row], now).attention.map(item => item.kind), ["ready"]);
  assert.deepEqual(teacherHomeSchema.parse(buildTeacherHome([row], deadline)).attention, [{
    kind: "missed_deadline", assignmentId: row.id, count: 2, names: ["Ada", "Bilal"],
    text: "2 students didn't take it before the deadline",
  }]);
});

test("teacher read service loads every attempt for each grant and only class reads fetch marking results", async () => {
  const first = attempt(1);
  const second = attempt(2);
  second.evaluation!.aiScore = 7;
  const row = assignment(participant("Ada", grant([first]), retake([second])));
  const record = { ...row, topicGuide: row.guide };
  const verifyProjection = (select: Record<string, unknown>, includeResult: boolean) => {
    const { participants } = select as { participants: { select: { grants: { select: { attempts: { take?: number; select: Record<string, unknown> } } } } } };
    const { attempts } = participants.select.grants.select;
    assert.equal(attempts.take, undefined);
    assert.equal(attempts.select.attemptNumber, true);
    const { select: evaluation } = attempts.select.evaluation as { select: Record<string, boolean> };
    for (const key of ["status", "teacherScore", "aiScore", "needsReview", "reviewResolvedAt"]) assert.equal(evaluation[key], true);
    assert.equal(Boolean(evaluation.result), includeResult);
  };
  const db = {
    classroom: { findFirst: async () => ({ id: "cs" }) },
    assignment: {
      async findMany({ select }: { select: Record<string, unknown> }) {
        verifyProjection(select, false);
        return [record];
      },
      async findUnique({ select }: { select: Record<string, unknown> }) {
        if (select.classroomId === true && !select.participants) return { classroomId: "cs" };
        verifyProjection(select, true);
        return record;
      },
    },
  } as unknown as TeacherResultsDeps["db"];
  const service = createTeacherResultsService({ db, canTeach: async () => true, now: () => now, timeZone: "Asia/Karachi" });
  const home = await service.getHome({ classroomId: "cs", userId: "owner" });
  const classView = await service.getClass({ assignmentId: row.id, userId: "owner" });
  assert.equal(home.assignments[0].median, 7);
  assert.equal(classView.students[0].attemptId, second.id);
});
