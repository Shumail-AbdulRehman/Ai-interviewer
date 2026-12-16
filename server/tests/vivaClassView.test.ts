import assert from "node:assert/strict";
import { test } from "node:test";
import { classViewSchema, topicGuideViewSchema } from "../src/viva/contracts/dto.js";
import { buildClassView, type TeacherAssignmentRow, type TeacherParticipantRow } from "../src/viva/results/classView.js";
import { buildTopicsView } from "../src/viva/results/topicsView.js";
import { buildMarkingResult, buildTopicGuide } from "./vivaFixtures.js";

const now = new Date("2026-12-11T12:00:00Z");
const guide = buildTopicGuide();
type Grant = TeacherParticipantRow["grants"][number];
type Attempt = Grant["attempts"][number];

function participant(id: string, attempt?: Attempt): TeacherParticipantRow {
  return {
    id,
    student: { fullName: id, email: `${id}@example.test` },
    grants: attempt ? [slotGrant(attempt)] : [],
  };
}

function slotGrant(...attempts: Attempt[]): Grant {
  return {
    id: "grant", type: "ORIGINAL", createdAt: now, opensAt: now, slotStartsAt: now, closesAt: now,
    revokedAt: null, maxAttempts: 1, attempts,
  };
}

function marked(id: string, aiScore: number, teacherScore: number | null = null, result = buildMarkingResult()): Attempt {
  return {
    id: `attempt-${id}`,
    attemptNumber: 1,
    status: "COMPLETED",
    startedAt: new Date("2026-12-11T11:00:00Z"),
    endedAt: new Date("2026-12-11T11:08:00Z"),
    reservationExpiresAt: null,
    slotConsumedAt: new Date("2026-12-11T11:00:00Z"),
    slotRefundedAt: null,
    evaluation: { status: "READY", aiScore, teacherScore, needsReview: false, reviewResolvedAt: null, result },
  };
}

function assignment(participants: TeacherParticipantRow[]): TeacherAssignmentRow {
  return {
    id: "hash-tables",
    classroomId: "cs",
    title: "Hash tables",
    interviewFrom: new Date("2026-12-11"),
    interviewTo: new Date("2026-12-12"),
    dueAt: new Date("2026-12-12T12:00:00Z"),
    status: "PUBLISHED",
    prepareStatus: "READY",
    guide,
    participants,
  };
}

test("counts assessed verdicts, sorts by not-understood share, and aligns each student's verdict order", () => {
  const second = buildMarkingResult();
  second.topics[0].points[0].correctedLater = false;
  second.topics[1].points[0].status = "not_shown";
  second.topics.push({
    ...second.topics[1],
    topicId: "clustering",
    points: guide.topics[4].understandingPoints.map(({ id }) => ({
      pointId: id, status: "not_shown", correctedLater: false, evidence: [],
    })),
  });
  const view = classViewSchema.parse(buildClassView(assignment([
    participant("Ada", marked("Ada", 6)),
    participant("Bilal", marked("Bilal", 3.5, null, second)),
  ]), now));

  assert.deepEqual(view.topics.map(({ id, understood, partly, notUnderstood }) =>
    [id, understood, partly, notUnderstood]), [
    ["clustering", 0, 0, 1],
    ["tombstones", 1, 0, 1],
    ["resizing", 0, 1, 1],
    ["collision-resolution", 0, 0, 0],
    ["hash-functions", 0, 0, 0],
  ]);
  assert.deepEqual(view.students.map(({ name, topicVerdicts }) => [name, topicVerdicts]), [
    ["Bilal", ["not", "not", "not", "not_asked", "not_asked"]],
    ["Ada", ["not_asked", "understood", "partly", "not_asked", "not_asked"]],
  ]);
});

test("chooses the most common guide belief by distinct students even when one student repeats a different belief", () => {
  const second = buildMarkingResult();
  const [wrong] = second.topics[0].wrongStatements;
  const other = { ...wrong, matchesWrongBeliefId: "search-whole-table" };
  second.topics[0].wrongStatements = [other, { ...other, answerSequence: 8 }, { ...other, answerSequence: 10 }, wrong];
  second.topics[1].wrongStatements = [{ ...wrong, matchesWrongBeliefId: null, matchesPointId: "load-performance" }];
  const view = buildClassView(assignment([
    participant("Ada", marked("Ada", 6)),
    participant("Bilal", marked("Bilal", 4, null, second)),
  ]), now);

  assert.deepEqual(view.topics.find(({ id }) => id === "tombstones")?.commonMistake, {
    text: guide.topics[0].wrongBeliefs[0].text,
    count: 2,
  });
  assert.equal(view.topics.find(({ id }) => id === "resizing")?.commonMistake, null);
});

test("uses teacher overrides for bins, below-five count and median and sorts unmarked students last", () => {
  const processing = marked("processing", 1);
  processing.evaluation!.status = "PROCESSING";
  const view = classViewSchema.parse(buildClassView(assignment([
    participant("Aaron", processing),
    participant("Bilal", marked("Bilal", 4.5, 8)),
    participant("Ada"),
    participant("Chen", marked("Chen", 4.5)),
    participant("Devi", marked("Devi", 10, 0)),
    participant("Esha", marked("Esha", 10)),
  ]), now));
  assert.deepEqual(view.distribution, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1]);
  assert.equal(view.median, 6.3);
  assert.equal(view.header.median, view.median);
  assert.equal(view.belowFive, 2);
  assert.deepEqual(view.students.map(({ name, score }) => [name, score]), [
    ["Devi", 0], ["Chen", 4.5], ["Bilal", 8], ["Esha", 10], ["Aaron", null], ["Ada", null],
  ]);
  assert.equal(view.students[0].status, "edited");
  assert.ok(view.students[4].topicVerdicts.every(verdict => verdict === "not_asked"));
});

test("maps slot and interview statuses and counts interviews independently of marking", () => {
  const base = marked("base", 5);
  const failed = { ...base.evaluation!, status: "FAILED" as const };
  const missed: TeacherParticipantRow = {
    ...participant("Missed"),
    grants: [slotGrant()],
  };
  const live: TeacherParticipantRow = {
    ...participant("Live"),
    grants: [slotGrant({ ...base, id: "live", status: "IN_PROGRESS", endedAt: null, evaluation: null })],
  };
  const view = buildClassView(assignment([
    participant("Marking", { ...base, evaluation: { ...failed, status: "PROCESSING" } }),
    participant("Failed", { ...base, evaluation: failed, endedAt: new Date("2026-12-11T11:04:00Z") }),
    live,
    missed,
    participant("Scheduled"),
  ]), now);

  assert.deepEqual(view.students.map(({ status }) => status), [
    "marking_failed", "in_interview", "marking", "missed_deadline", "not_taken",
  ]);
  assert.equal(view.header.missed, 1);
  assert.equal(view.header.state, "finished");
  assert.equal(view.interviewed, 2);
  assert.equal(view.total, 5);
  assert.equal(view.avgDurationSec, null);
  assert.equal(view.median, null);
});

test("projects the topics DTO with the PDF name and all guide fields except probe ideas", () => {
  const view = topicGuideViewSchema.parse(buildTopicsView(guide, "hash-tables.pdf"));
  assert.equal(view.pdfName, "hash-tables.pdf");
  assert.deepEqual(view.topics, guide.topics.map(({ probeIdeas: _probeIdeas, ...topic }) => topic));
});
