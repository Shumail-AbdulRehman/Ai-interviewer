import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import {
  assignmentSummarySchema, classViewSchema, createAssignmentBodySchema, joinInterviewResponseSchema,
  newSlotResponseSchema, notEnoughTimeDetailsSchema, pdfUploadResponseSchema, prepareStatusSchema,
  setScoreBodySchema, studentInterviewsSchema, studentReportSchema, teacherHomeQuerySchema,
  teacherHomeSchema, topicGuideViewSchema,
} from "../src/viva/contracts/dto.js";
import { liveControlFrameSchema, liveHeaderSchema, liveQuestionSchema } from "../src/viva/contracts/liveTurn.js";
import { markingResultSchema } from "../src/viva/contracts/marking.js";
import { topicGuideSchema } from "../src/viva/contracts/topicGuide.js";
import { verifyQuote } from "../src/viva/quotes.js";
import { markAttemptPayloadSchema, prepareAssignmentPayloadSchema } from "../src/viva/queues.js";
import { buildMarkingResult, buildTopicGuide, buildTranscript } from "./vivaFixtures.js";

test("the hash-table topic guide fixture parses", () => {
  const guide = buildTopicGuide();
  assert.equal(guide.topics.length, 5);
  assert.deepEqual(topicGuideSchema.parse(guide), guide);
});

test("a six-topic guide with six core topics is rejected", () => {
  const guide = buildTopicGuide();
  const extra = guide.topics[4];
  extra.kind = "core";
  guide.topics.push({
    ...extra,
    id: "new-core",
    understandingPoints: extra.understandingPoints.map(point => ({ ...point, id: `new-${point.id}` })),
    wrongBeliefs: [],
  });
  const result = topicGuideSchema.safeParse(guide);
  assert.equal(result.success, false);
  if (!result.success) assert.deepEqual(result.error.issues.map(issue => issue.path), [["topics"]]);
});

test("a point ID duplicated across topics is rejected", () => {
  const guide = buildTopicGuide();
  guide.topics[1].understandingPoints[0].id = guide.topics[0].understandingPoints[0].id;
  assert.equal(topicGuideSchema.safeParse(guide).success, false);
});

test("IDs must also be unique across topic, point and wrong belief fields", () => {
  const guide = buildTopicGuide();
  guide.topics[1].wrongBeliefs[0].id = guide.topics[0].id;
  assert.equal(topicGuideSchema.safeParse(guide).success, false);
});

test("a topic with one understanding point is rejected", () => {
  const guide = buildTopicGuide();
  guide.topics[0].understandingPoints.pop();
  guide.topics[0].understandingPoints.pop();
  assert.equal(topicGuideSchema.safeParse(guide).success, false);
});

test("a live header rejects an unknown move or oversized gap", () => {
  const header = { verdict: "wrong", move: "test_claim", gap: "x".repeat(120) };
  assert.equal(liveHeaderSchema.safeParse({ ...header, move: "explain" }).success, false);
  assert.equal(liveHeaderSchema.safeParse({ ...header, gap: "x".repeat(121) }).success, false);
});

test("a live header accepts all eight intents and defaults to answer for legacy input", () => {
  const header = { verdict: "no_answer", move: "step_down", gap: "" };
  assert.deepEqual(liveHeaderSchema.parse(header), { ...header, intent: "answer" });
  for (const intent of [
    "answer", "dont_know", "skip_request", "repeat_request", "clarify_request", "think_time",
    "asks_examiner", "unclear",
  ]) {
    assert.deepEqual(liveHeaderSchema.parse({ ...header, intent }), { ...header, intent });
  }
  assert.equal(liveHeaderSchema.safeParse({ ...header, intent: "explain" }).success, false);
  assert.equal(liveHeaderSchema.safeParse({ ...header, intent: null }).success, false);
  assert.equal(liveHeaderSchema.safeParse({ ...header, action: "repeat" }).success, false);
});

test("the two live control frames carry only their type", () => {
  for (const type of ["control.repeat", "control.need_time"]) {
    assert.deepEqual(liveControlFrameSchema.parse({ type }), { type });
    assert.equal(liveControlFrameSchema.safeParse({ type, intent: "answer" }).success, false);
  }
  assert.equal(liveControlFrameSchema.safeParse({ type: "control.skip" }).success, false);
});

test("the live question limit allows 240 characters and empty transition text", () => {
  assert.equal(liveQuestionSchema.safeParse("").success, true);
  assert.equal(liveQuestionSchema.safeParse("x".repeat(240)).success, true);
  assert.equal(liveQuestionSchema.safeParse("x".repeat(241)).success, false);
});

test("the marking fixture parses and every quote belongs to its cited student answer", () => {
  const marking = buildMarkingResult();
  const transcript = buildTranscript();
  assert.deepEqual(markingResultSchema.parse(marking), marking);
  for (const topic of marking.topics) {
    for (const { answerSequence, quote } of topic.wrongStatements) {
      assert.equal(verifyQuote(transcript, answerSequence, quote).found, true);
    }
    for (const { answerSequence, text } of topic.points.flatMap(point => point.evidence)) {
      assert.equal(verifyQuote(transcript, answerSequence, text).found, true);
    }
  }
  assert.equal(markingResultSchema.safeParse({ ...marking, score: 10 }).success, false);
});

test("a wrong statement requires exactly one reference to a point or belief", () => {
  const marking = buildMarkingResult();
  const statement = marking.topics[0].wrongStatements[0];
  statement.matchesPointId = "empty-slot";
  assert.equal(markingResultSchema.safeParse(marking).success, false);
  statement.matchesWrongBeliefId = null;
  assert.equal(markingResultSchema.safeParse(marking).success, true);
  statement.matchesPointId = null;
  assert.equal(markingResultSchema.safeParse(marking).success, false);
});

test("the model contracts export strict JSON Schema objects", () => {
  for (const schema of [topicGuideSchema, liveHeaderSchema, markingResultSchema]) {
    const jsonSchema = z.toJSONSchema(schema);
    assert.equal(jsonSchema.type, "object");
    assert.equal(jsonSchema.additionalProperties, false);
    assert.deepEqual(jsonSchema.required, Object.keys(jsonSchema.properties ?? {}));
  }
});

test("the live header input schema keeps intent optional", () => {
  const schema = z.toJSONSchema(liveHeaderSchema, { io: "input" });
  assert.deepEqual(schema.required, ["verdict", "move", "gap"]);
  assert.equal(schema.properties?.intent.default, "answer");
});

test("create assignment validates a timestamp and strips legacy schedule fields", () => {
  const body = { title: "Hash tables", deadline: "2026-12-15T17:00:00+05:00" };
  assert.deepEqual(createAssignmentBodySchema.parse(body), body);
  assert.deepEqual(createAssignmentBodySchema.parse({ ...body, dailyStart: null, dailyEnd: "later" }), body);
  for (const deadline of ["2026-02-30T17:00:00Z", "2026-12-15", "2026-12-15T17:00:00", undefined]) {
    assert.equal(createAssignmentBodySchema.safeParse({ ...body, deadline }).success, false);
  }
  assert.equal(createAssignmentBodySchema.safeParse({ ...body, deadline: null, interviewTo: "2026-12-15" }).success, false);
});

test("responses validate assignment, preparation, class, and topic view data", () => {
  const summary = assignmentSummarySchema.parse({
    id: "a1", title: "Hash tables", classroomId: "c1", interviewFrom: "2026-12-15", interviewTo: "2026-12-17",
    topicCount: 5, prepareStatus: "READY", done: 1, total: 2, missed: 0, median: 5.3, state: "running",
  });
  teacherHomeQuerySchema.parse({ classroomId: "c1" });
  const header = {
    ...summary, deadline: "2026-12-17T16:30:00Z", deadlinePassed: false, participants: 2,
    taken: 1, notTaken: 1, inInterview: 0, belowFive: 0, toCheck: 0, state: "open",
  };
  teacherHomeSchema.parse({ assignments: [header], attention: [] });
  prepareStatusSchema.parse({
    status: "PREPARING", step: "READ_PDF", error: null,
    steps: [{ key: "READ_PDF", state: "active", detail: null }],
  });
  notEnoughTimeDetailsSchema.parse({ needed: 20, available: 10 });
  pdfUploadResponseSchema.parse({ pages: 3, ok: true });
  const classView = {
    header, topics: [], distribution: Array<number>(11).fill(0), median: 5.3,
    belowFive: 0, interviewed: 1, total: 2, avgDurationSec: 431, students: [],
  };
  classViewSchema.parse(classView);
  assert.equal(classViewSchema.safeParse({ ...classView, distribution: [1, 2] }).success, false);

  const { topics } = buildTopicGuide();
  topicGuideViewSchema.parse({ pdfName: "hash-tables.pdf", topics: topics.map(({ probeIdeas, ...topic }) => topic) });
  assert.equal(topicGuideViewSchema.safeParse({ pdfName: "hash-tables.pdf", topics }).success, false);
});

test("the score override validates half-points, score range and a meaningful reason", () => {
  assert.deepEqual(setScoreBodySchema.parse({ score: 7.5, reason: "  Retest in class  " }), {
    score: 7.5, reason: "Retest in class",
  });
  for (const score of [7.3, 11, -0.5]) {
    assert.equal(setScoreBodySchema.safeParse({ score, reason: "Retest" }).success, false);
  }
  for (const reason of ["  no  ", "x".repeat(501)]) {
    assert.equal(setScoreBodySchema.safeParse({ score: 8, reason }).success, false);
  }
});

test("the report permits a pending evaluation and student cards reject score fields", () => {
  studentReportSchema.parse({
    student: { name: "Hamza Raza", roll: null },
    attempt: { id: "attempt-1", assignmentId: "a1", startedAt: null, participantId: "p1", durationSec: null, disconnections: { count: 0, offlineSec: 0 }, connectionLost: false, markingStatus: "marking" },
    aiScore: null, teacherScore: null, teacherReason: null, scoreStatus: null, summary: null,
    needsReview: false, reviewReasons: [], earlierAttempts: [], topics: [], transcript: [],
  });
  const slot = newSlotResponseSchema.parse({
    slotStartsAt: "2026-12-15T05:20:00Z", opensAt: "2026-12-15T05:15:00Z", closesAt: "2026-12-15T05:35:00Z",
  });
  const card = { ...slot, assignment: { id: "a1", title: "Hash tables", course: "Data Structures", classroomId: "ds" }, state: "open", isRetake: false, durationSec: null };
  studentInterviewsSchema.parse([card]);
  assert.equal(studentInterviewsSchema.safeParse([{ ...card, score: 9 }]).success, false);
  joinInterviewResponseSchema.parse({ attemptId: "attempt-1", ticket: "one-use-ticket" });
});

test("queue payloads require IDs and a positive integral marking generation", () => {
  assert.deepEqual(prepareAssignmentPayloadSchema.parse({ assignmentId: "a1" }), { assignmentId: "a1" });
  assert.equal(prepareAssignmentPayloadSchema.safeParse({ assignmentId: "" }).success, false);
  assert.deepEqual(markAttemptPayloadSchema.parse({ attemptId: "attempt-1", generation: 1 }), {
    attemptId: "attempt-1", generation: 1,
  });
  for (const generation of [0, -1, 1.5, "2"]) {
    assert.equal(markAttemptPayloadSchema.safeParse({ attemptId: "attempt-1", generation }).success, false);
  }
});
