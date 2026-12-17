import assert from "node:assert/strict";
import { test } from "node:test";
import { studentReportSchema } from "../src/viva/contracts/dto.js";
import { buildStudentReport, type StudentReportRow } from "../src/viva/results/studentReport.js";
import { buildMarkingResult, buildTopicGuide, buildTranscript } from "./vivaFixtures.js";

const startedAt = new Date("2026-12-11T08:00:00Z");

function fixture() {
  const guide = buildTopicGuide();
  const result = buildMarkingResult();
  const messages: StudentReportRow["messages"][number][] = buildTranscript().map(message => ({
    ...message,
    kind: message.role === "USER" ? "ANSWER" : "QUESTION",
    createdAt: startedAt,
    displayContent: message.sequence === 2 ? "Rewritten for display" : null,
  }));
  const row = {
    id: "attempt-1",
    status: "COMPLETED",
    startedAt,
    endedAt: new Date("2026-12-11T08:06:12.800Z"),
    participant: { id: "participant-1", assignmentId: "assignment-1", student: { fullName: " Hamza Raza ", email: "hamza@example.test" } },
    assignmentSnapshot: { topicGuide: guide },
    messages,
    evaluation: {
      status: "READY",
      aiScore: { toNumber: () => 4.5 },
      teacherScore: { toNumber: () => 5 },
      teacherScoreReason: "Explained in class",
      scoreStatus: "SCORED",
      needsReview: true,
      reviewResolvedAt: null,
      reviewReasons: ["low_confidence"],
      result,
    },
  } satisfies StudentReportRow;
  return { row, guide, result, messages };
}

test("orders topics by verdict and lists core topics before extra topics at equal verdict", () => {
  const { row, guide, result, messages } = fixture();
  result.topics[0].points[0].correctedLater = false;
  // Put the extra topic first in the guide to prove the tie-break does not follow guide order.
  guide.topics.unshift(guide.topics.pop()!);
  for (const [index, topicId] of ["clustering", "hash-functions"].entries()) {
    const topic = guide.topics.find(topic => topic.id === topicId)!;
    messages.push({ ...messages[0], sequence: 7 + index, topicId });
    result.topics.push({
      topicId,
      points: topic.understandingPoints.map(point => ({
        pointId: point.id, status: topicId === "clustering" ? "not_shown" : "shown_with_reasoning",
        correctedLater: false, evidence: [],
      })),
      wrongStatements: [],
      confidence: "high",
      finding: "Topic finding.",
    });
  }

  const report = studentReportSchema.parse(buildStudentReport(row));
  assert.deepEqual(report.topics.map(({ id, verdict }) => [id, verdict]), [
    ["tombstones", "not"], ["clustering", "not"], ["resizing", "partly"],
    ["hash-functions", "understood"], ["collision-resolution", "not_asked"],
  ]);
});

test("labels the probe, highlights the original answer, and flags the step that exposed the mistake", () => {
  const { row, result, messages } = fixture();
  const mark = result.topics[0];
  mark.points[0].correctedLater = false;
  messages[1].content = `🙂 ${messages[1].content}`;
  messages.reverse();

  const report = studentReportSchema.parse(buildStudentReport(row));
  const [topic] = report.topics;
  const [opening, probe] = topic.steps;
  assert.equal(opening.kind, "Opening question");
  assert.equal(opening.broke, false);
  assert.deepEqual(opening.highlights, [{ start: 3, end: 3 + mark.wrongStatements[0].quote.length, tone: "wrong" }]);
  assert.equal(opening.answerSequence, 2);
  assert.deepEqual(opening.wrongStatements, [{
    start: 3, end: 3 + mark.wrongStatements[0].quote.length,
    why: mark.wrongStatements[0].why, correctIdea: mark.wrongStatements[0].correctIdea, exposedByQuestionSequence: 3,
  }]);
  assert.equal(probe.kind, "Tested the claim");
  assert.equal(probe.questionSequence, 3);
  assert.equal(probe.broke, true);
  assert.ok(probe.highlights.some(span => span.tone === "right"));
  assert.equal(topic.whatsWrong, mark.wrongStatements[0].why);
  assert.equal(topic.correctIdea, mark.wrongStatements[0].correctIdea);
  assert.equal(report.transcript[1].sequence, 2);
  assert.equal(report.transcript[1].displayText, "Rewritten for display");
  assert.equal(report.transcript[1].text, opening.answer);
});

test("an understood topic retains the earlier mistake, exposing probe, and later verified correction", () => {
  const { row, result } = fixture();
  const report = studentReportSchema.parse(buildStudentReport({
    ...row, evaluation: { ...row.evaluation, reviewResolvedAt: startedAt },
  }));
  const understood = report.topics.find(topic => topic.id === "tombstones");
  assert.equal(understood?.verdict, "understood");
  assert.equal(understood.evidenceLine, result.topics[0].finding);
  const [opening, probe] = understood.steps;
  assert.equal(opening.wrongStatements?.[0].why, result.topics[0].wrongStatements[0].why);
  assert.equal(opening.wrongStatements?.[0].exposedByQuestionSequence, probe.questionSequence);
  assert.equal(opening.showsCorrection, false);
  assert.equal(probe.showsCorrection, true);
  assert.equal(probe.answerSequence, 4);
  const correction = result.topics[0].points[0].evidence[0].text;
  assert.ok(probe.highlights.some(span => span.tone === "right" && probe.answer?.slice(span.start, span.end) === correction));
  assert.equal(report.summary, result.summary);
  assert.equal(report.aiScore, 4.5);
  assert.equal(report.teacherScore, 5);
  assert.equal(report.teacherReason, "Explained in class");
  assert.equal(report.scoreStatus, "SCORED");
  assert.equal(report.needsReview, false);
  assert.deepEqual(report.reviewReasons, ["low_confidence"]);
  assert.equal(report.attempt.durationSec, 372);
  assert.equal(report.student.name, "Hamza Raza");
});

test("returns every verified explanation in answer and quote order, including an unpaired answer", () => {
  const { row, result, messages } = fixture();
  const mark = result.topics[0];
  const [first] = mark.wrongStatements;
  messages.push({ ...messages[1], sequence: 7, content: "It checks every slot" });
  mark.wrongStatements.unshift(
    { ...first, answerSequence: 7, quote: "It checks every slot", why: "Search has a stopping condition.",
      correctIdea: "Stop at an empty slot.", exposedByQuestionSequence: 5 },
    { ...first, quote: "search phir bhi chalti rahegi", why: "An empty slot stops this search.",
      correctIdea: "Continue only past occupied slots and tombstones.", exposedByQuestionSequence: null },
  );
  messages.reverse();

  const topic = studentReportSchema.parse(buildStudentReport(row)).topics.find(topic => topic.id === "tombstones")!;
  const [opening, , unpaired] = topic.steps;
  assert.deepEqual(opening.wrongStatements?.map(evidence => ({
    quote: opening.answer?.slice(evidence.start, evidence.end),
    why: evidence.why,
    correctIdea: evidence.correctIdea,
    probe: evidence.exposedByQuestionSequence,
  })), [
    { quote: first.quote, why: first.why, correctIdea: first.correctIdea, probe: 3 },
    { quote: "search phir bhi chalti rahegi", why: "An empty slot stops this search.",
      correctIdea: "Continue only past occupied slots and tombstones.", probe: null },
  ]);
  assert.equal(unpaired.question, null);
  assert.equal(unpaired.answerSequence, 7);
  assert.equal(unpaired.wrongStatements?.[0].correctIdea, "Stop at an empty slot.");
  assert.equal(unpaired.wrongStatements?.[0].exposedByQuestionSequence, null);
});

test("drops unverified wrong quotes and leaves unanswered probes without highlights", () => {
  const { row, result, messages } = fixture();
  const mark = result.topics[0];
  mark.points[0].correctedLater = false;
  mark.wrongStatements[0].quote = "Words absent from this answer";
  messages.splice(3, 1);
  const topic = buildStudentReport(row).topics[0];
  assert.equal(topic.whatsWrong, null);
  assert.ok(topic.steps.every(step => step.wrongStatements?.length === 0));
  assert.ok(topic.steps.every(step => !step.broke && step.highlights.length === 0));
  assert.equal(topic.steps[1].answer, null);
});

test("keeps the transcript available while marking is pending, failed, or from an older schema", () => {
  const { row } = fixture();
  for (const status of ["QUEUED", "FAILED", "READY"] as const) {
    const report = studentReportSchema.parse(buildStudentReport({
      ...row, assignmentSnapshot: null, evaluation: { ...row.evaluation, status, result: { schemaVersion: 3 } },
    }));
    assert.equal(report.attempt.markingStatus, { QUEUED: "marking", FAILED: "marking_failed", READY: "marked" }[status]);
    assert.equal(report.summary, null);
    assert.deepEqual(report.topics, []);
    assert.equal(report.transcript.length, row.messages.length);
  }
});

test("a report shows Hindi script as Roman Urdu with the marks on the same words, and leaves the stored words alone", () => {
  const { row, result, messages } = fixture();
  const mark = result.topics.find(topic => topic.wrongStatements.length)!;
  const wrong = mark.wrongStatements[0];
  const answer = messages.find(message => message.sequence === wrong.answerSequence)!;
  const stored = "मुझे लगता है स्लॉट खाली कर दो, search फिर भी चलती रहेगी";
  Object.assign(answer, { content: stored, displayContent: null });
  wrong.quote = "search फिर भी चलती रहेगी";

  const report = studentReportSchema.parse(buildStudentReport(row));
  assert.doesNotMatch(JSON.stringify(report), /\p{Script=Devanagari}/u);
  const step = report.topics.flatMap(topic => topic.steps).find(({ answerSequence }) => answerSequence === wrong.answerSequence)!;
  assert.match(step.answer!, /^mujhe lagta hai slot khali kar do, search phir bhi /);
  const marked = step.highlights.find(({ tone }) => tone === "wrong")!;
  assert.match(step.answer!.slice(marked.start, marked.end), /^search phir bhi \w+ \w+$/);
  assert.equal(report.transcript.find(({ sequence }) => sequence === wrong.answerSequence)!.text, step.answer);
  assert.equal(answer.content, stored);
});
