import assert from "node:assert/strict";
import { test } from "node:test";
import type { MarkedTopic, PointStatus } from "../src/viva/contracts/marking.js";
import { scoreAttempt, topicVerdict } from "../src/viva/scoring.js";
import { buildMarkingResult, buildTopicGuide } from "./vivaFixtures.js";

const guide = buildTopicGuide();
const topicIds = guide.topics.map(topic => topic.id);

function markTopics(statuses: PointStatus[]): MarkedTopic[] {
  return guide.topics.map((topic, index) => ({
    topicId: topic.id,
    points: topic.understandingPoints.map(point => ({
      pointId: point.id,
      status: statuses[index] ?? "not_shown",
      correctedLater: false,
      evidence: [],
    })),
    wrongStatements: [],
    finding: "Scoring fixture.",
    confidence: "high",
  }));
}

test("understanding every asked core and extra topic scores 10.0", () => {
  const markedTopics = markTopics(topicIds.map(() => "shown_with_reasoning"));
  const result = scoreAttempt({ guide, markedTopics, askedTopicIds: topicIds, endedBy: "COMPLETED" });
  assert.equal(result.score, 10);
  assert.equal(result.scoreStatus, "SCORED");
  assert.deepEqual(result.topicVerdicts, topicIds.map(topicId => ({ topicId, verdict: "understood" })));
});

test("two understood core, one partly core, one missed core and one missed asked extra score 5.5", () => {
  const markedTopics = markTopics(["shown_with_reasoning", "shown_with_reasoning", "stated_only", "not_shown", "not_shown"]);
  const result = scoreAttempt({ guide, markedTopics, askedTopicIds: topicIds, endedBy: "COMPLETED" });
  assert.equal(result.score, 5.5);
  assert.deepEqual(result.topicVerdicts.map(topic => topic.verdict), ["understood", "understood", "partly", "not", "not"]);
});

test("an unasked core topic counts zero unless technical failure excludes it", () => {
  const markedTopics = markTopics(topicIds.map(() => "shown_with_reasoning"));
  const input = { guide, markedTopics, askedTopicIds: topicIds.slice(0, 3) };
  const completed = scoreAttempt({ ...input, endedBy: "COMPLETED" });
  const failed = scoreAttempt({ ...input, endedBy: "TECHNICAL_FAILURE" });
  assert.equal(completed.score, 7.5);
  assert.equal(completed.scoreStatus, "SCORED");
  assert.equal(failed.score, 10);
  assert.equal(failed.scoreStatus, "INCOMPLETE");
  assert.deepEqual(failed.topicVerdicts.slice(3).map(topic => topic.verdict), ["not_asked", "not_asked"]);
});

test("an unasked extra topic never counts, even if it has marks", () => {
  const markedTopics = markTopics(["shown_with_reasoning", "shown_with_reasoning", "shown_with_reasoning", "shown_with_reasoning", "not_shown"]);
  for (const endedBy of ["COMPLETED", "TECHNICAL_FAILURE"]) {
    const result = scoreAttempt({ guide, markedTopics, askedTopicIds: topicIds.slice(0, 4), endedBy });
    assert.equal(result.score, 10);
    assert.equal(result.topicVerdicts.at(-1)?.verdict, "not_asked");
  }
});

test("a later correction clears a contradiction and independent reasoning earns understood", () => {
  const [{ points }] = buildMarkingResult().topics;
  assert.equal(topicVerdict(points), "understood");
  points[0].correctedLater = false;
  assert.equal(topicVerdict(points), "not");
});

test("stating all points without reasoning or showing only some points earns partly", () => {
  const stated = { status: "stated_only", correctedLater: false } as const;
  const reasoned = { status: "shown_with_reasoning", correctedLater: false } as const;
  const absent = { status: "not_shown", correctedLater: false } as const;
  assert.equal(topicVerdict([stated, stated]), "partly");
  assert.equal(topicVerdict([reasoned, absent]), "partly");
  assert.equal(topicVerdict([absent, absent]), "not");
  assert.equal(topicVerdict([]), "not");
});

test("scoring treats absent guide points as not shown, ignoring unknown point IDs", () => {
  const markedTopics = markTopics(["shown_with_reasoning"]);
  markedTopics[0].points[0].pointId = "unknown";
  const result = scoreAttempt({ guide, markedTopics, askedTopicIds: [topicIds[0]], endedBy: "COMPLETED" });
  assert.equal(result.topicVerdicts[0].verdict, "partly");
});

test("rounding takes a score of 1.25 up to the next half point", () => {
  const result = scoreAttempt({
    guide, markedTopics: markTopics(["stated_only"]), askedTopicIds: topicIds.slice(0, 4), endedBy: "COMPLETED",
  });
  assert.equal(result.score, 1.5);
});

test("a technical failure before any topic was asked produces an incomplete null score", () => {
  const result = scoreAttempt({ guide, markedTopics: [], askedTopicIds: [], endedBy: "TECHNICAL_FAILURE" });
  assert.equal(result.score, null);
  assert.equal(result.scoreStatus, "INCOMPLETE");
});
