import assert from "node:assert/strict";
import test from "node:test";
import {
  classViewPollInterval, topicCountsLabel, visibleStudents,
} from "../src/lib/classViewModel.ts";
import type { ClassView, StudentRow } from "../src/lib/vivaTypes.ts";

function student(name: string, overrides: Partial<StudentRow> = {}): StudentRow {
  return {
    participantId: name, attemptId: null, markingAttemptId: null, takenAt: null, retakeClosesAt: null, name, roll: null, slotStartsAt: null, status: "not_taken",
    needsReview: false, topicVerdicts: [], score: null, ...overrides,
  };
}

const students = [
  student("Aisha"),
  student("Bilal", { status: "edited", score: 4.5, needsReview: true }),
  student("Dania", { status: "missed_deadline" }),
  student("Hassan", { status: "marked", score: 5 }),
  student("Fatima", { status: "marked", score: 0 }),
  student("Zainab", { status: "edited", score: 5 }),
];

test("Below 5 uses effective scores and includes zero, excluding 5 and unmarked rows", () => {
  assert.deepEqual(visibleStudents(students, "belowFive", "score").map(row => row.name), ["Fatima", "Bilal"]);
});

test("Missed keeps only missed rows and the review filter only flagged rows", () => {
  assert.deepEqual(visibleStudents(students, "missed", "name").map(row => row.name), ["Dania"]);
  assert.deepEqual(visibleStudents(students, "review", "name").map(row => row.name), ["Bilal"]);
});

test("Score order places unmarked rows last and breaks ties by name", () => {
  const original = [...students];
  assert.deepEqual(visibleStudents(students, "all", "score").map(row => row.name),
    ["Fatima", "Bilal", "Hassan", "Zainab", "Aisha", "Dania"]);
  assert.deepEqual(visibleStudents(students, "all", "name").map(row => row.name),
    ["Aisha", "Bilal", "Dania", "Fatima", "Hassan", "Zainab"]);
  assert.deepEqual(students, original);
});

test("Topic counts include its name and each verdict in the accessible label", () => {
  assert.equal(topicCountsLabel({
    id: "collisions", name: "Hash collisions", kind: "core", understood: 9, partly: 14, notUnderstood: 19,
    commonMistake: null,
  }), "Hash collisions: 9 understood, 14 partly, 19 not understood");
});

test("The class view polls every 30 seconds only while an interview or marking is active", () => {
  const view = (status: StudentRow["status"]): ClassView => ({
    header: {
      id: "a1", title: "Hash tables", classroomId: "c1", interviewFrom: "2026-12-15", interviewTo: "2026-12-17",
      deadline: "2026-12-17T20:00:00Z", deadlinePassed: false, participants: 1, taken: 0,
      inInterview: 0, notTaken: 1, belowFive: 0, toCheck: 0, topicCount: 0, prepareStatus: "READY", done: 0, total: 1, missed: 0, median: null, state: "running",
    },
    topics: [], distribution: Array(11).fill(0), median: null, belowFive: 0, interviewed: 0, total: 1,
    avgDurationSec: null, students: [student("Aisha", { status })],
  });
  assert.equal(classViewPollInterval(view("in_interview")), 30_000);
  assert.equal(classViewPollInterval(view("marking")), 30_000);
  assert.equal(classViewPollInterval(view("not_taken")), false);
  assert.equal(classViewPollInterval(view("marking_failed")), false);
  assert.equal(classViewPollInterval(undefined), false);
});
