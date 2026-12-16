import assert from "node:assert/strict";
import test from "node:test";
import {
  failedMarkingAttemptIds,
  firstFlaggedAttemptId,
  missedParticipantIds,
  teacherHomePollInterval,
} from "../src/lib/teacherHomeModel.ts";
import type { TeacherAssignmentSummary, StudentRow } from "../src/lib/vivaTypes.ts";

const assignment: TeacherAssignmentSummary = {
  id: "assignment",
  classroomId: "course",
  title: "Hash tables",
  interviewFrom: "2026-12-15",
  interviewTo: "2026-12-17",
  deadline: "2026-12-17T20:00:00Z", deadlinePassed: false, participants: 42, taken: 31,
  inInterview: 0, notTaken: 11, belowFive: 2, toCheck: 1,
  topicCount: 5,
  prepareStatus: "READY",
  done: 31,
  total: 42,
  missed: 2,
  median: 6.5,
  state: "running",
};

const student: StudentRow = {
  participantId: "pilot",
  attemptId: null,
  markingAttemptId: null,
  takenAt: null,
  retakeClosesAt: null,
  name: "Same Name",
  roll: null,
  slotStartsAt: null,
  status: "not_taken",
  needsReview: false,
  topicVerdicts: [],
  score: null,
};

test("home polls every 30 seconds only when an assignment is preparing or running", () => {
  const scheduled = { ...assignment, state: "scheduled" } as const;
  assert.equal(teacherHomePollInterval(undefined), false);
  assert.equal(teacherHomePollInterval({ attention: [], assignments: [] }), false);
  assert.equal(teacherHomePollInterval({ attention: [], assignments: [scheduled] }), false);
  assert.equal(teacherHomePollInterval({ attention: [], assignments: [scheduled, assignment] }), 30_000);
  assert.equal(teacherHomePollInterval({ attention: [], assignments: [{ ...assignment, state: "preparing" }] }), 30_000);
});

test("bulk actions select the current eligible IDs even when students share a name", () => {
  const students: StudentRow[] = [
    student,
    { ...student, participantId: "missed-1", status: "missed_deadline" },
    { ...student, participantId: "missed-2", status: "missed_deadline" },
    { ...student, participantId: "failed-1", status: "marking_failed", attemptId: "older-ready-attempt", markingAttemptId: "attempt-1" },
    { ...student, participantId: "failed-2", status: "marking_failed", markingAttemptId: "attempt-2" },
    { ...student, participantId: "failed-without-attempt", status: "marking_failed" },
    { ...student, participantId: "marking", status: "marking", attemptId: "attempt-3" },
  ];
  assert.deepEqual(missedParticipantIds(students), ["missed-1", "missed-2"]);
  assert.deepEqual(failedMarkingAttemptIds(students), ["attempt-1", "attempt-2"]);
});

test("Open selects the first flagged attempt in home order, regardless of class order", () => {
  const students: StudentRow[] = [
    { ...student, participantId: "a", attemptId: "unflagged" },
    { ...student, participantId: "b", needsReview: true },
    { ...student, participantId: "d", needsReview: true, attemptId: "second-flagged" },
    { ...student, participantId: "c", needsReview: true, attemptId: "first-flagged" },
  ];
  assert.equal(firstFlaggedAttemptId(students), "first-flagged");
  assert.equal(firstFlaggedAttemptId(students.slice(0, 2)), null);
});
