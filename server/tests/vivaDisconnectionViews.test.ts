import assert from "node:assert/strict";
import { test } from "node:test";
import { studentInterviewsSchema, studentReportSchema } from "../src/viva/contracts/dto.js";
import { CONNECTION_LOST } from "../src/viva/jobs/completeAttempt.js";
import { summarizeTeacherAssignment, type TeacherAssignmentRow } from "../src/viva/results/classView.js";
import { buildStudentReport, type StudentReportRow } from "../src/viva/results/studentReport.js";
import { buildStudentInterviews } from "../src/viva/student/studentInterviews.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const at = (minutes: number) => new Date(Date.parse("2026-12-17T10:00:00Z") + minutes * 60_000);
const gap = { from: at(2).getTime(), to: at(6).getTime() };

/** The length of one interview on the report, the class page and the student's list. */
function lengths(interview: { endedAt: Date; disconnections?: unknown; disconnectedAt?: Date; failureCode?: string }) {
  const attempt = {
    id: "attempt", attemptNumber: 1, status: "COMPLETED", startedAt: at(0), disconnections: undefined, disconnectedAt: null, failureCode: null,
    resumeUntil: null, finishBy: at(17), socketEpoch: 2, reservationExpiresAt: null, slotConsumedAt: at(0), slotRefundedAt: null, ...interview,
    evaluation: { status: "READY", aiScore: { toNumber: () => 8 }, teacherScore: null, needsReview: false, reviewResolvedAt: null, result: null },
  } as const;
  const grant = {
    id: "grant", type: "ORIGINAL", createdAt: at(-60), opensAt: at(-60), slotStartsAt: null, closesAt: at(60), revokedAt: null, maxAttempts: 1, attempts: [attempt],
  } as const;
  const report = studentReportSchema.parse(buildStudentReport({
    ...attempt, assignmentSnapshot: buildTopicGuide(), messages: [],
    participant: { id: "participant", assignmentId: "assignment", student: { fullName: "Ali", email: "ali@example.test" } },
    evaluation: { ...attempt.evaluation, teacherScoreReason: null, scoreStatus: "SCORED", reviewReasons: [] },
  } as unknown as StudentReportRow));
  const assignment = { id: "assignment", title: "Hash tables", classroomId: "ds", interviewFrom: at(-60), interviewTo: at(60), dueAt: at(60), status: "PUBLISHED", prepareStatus: "READY", guide: null };
  const classroom = summarizeTeacherAssignment({
    ...assignment, participants: [{ id: "participant", student: { fullName: "Ali", email: "ali@example.test" }, grants: [grant] }],
  } as unknown as TeacherAssignmentRow, at(30));
  const [card] = studentInterviewsSchema.parse(buildStudentInterviews([{
    assignment: { ...assignment, topicGuide: buildTopicGuide(), classroom: { id: "ds", name: "Data Structures" } }, grants: [grant],
  } as unknown as Parameters<typeof buildStudentInterviews>[0][number]], at(30)));
  return { report: report.attempt, inClass: JSON.stringify(classroom), card: card.durationSec };
}

test("four minutes offline do not make the interview longer anywhere", () => {
  const plain = lengths({ endedAt: at(6) });
  const dropped = lengths({ endedAt: at(10), disconnections: [gap] });
  assert.deepEqual([plain.report.durationSec, plain.card], [360, 360]);
  assert.deepEqual([dropped.report.durationSec, dropped.card], [360, 360]);
  assert.equal(dropped.inClass, plain.inClass);
  assert.deepEqual(dropped.report.disconnections, { count: 1, offlineSec: 240 });
  assert.equal(dropped.report.connectionLost, false);
  assert.equal(dropped.report.participantId, "participant");
});

test("an interview nobody came back to says so, and one from before this feature shows nothing", () => {
  const lost = lengths({ endedAt: at(11), disconnections: [gap], disconnectedAt: at(10), failureCode: CONNECTION_LOST }).report;
  assert.deepEqual([lost.durationSec, lost.disconnections, lost.connectionLost], [360, { count: 2, offlineSec: 300 }, true]);
  const old = lengths({ endedAt: at(6), disconnections: [] }).report;
  assert.deepEqual([old.disconnections, old.connectionLost], [{ count: 0, offlineSec: 0 }, false]);
});
