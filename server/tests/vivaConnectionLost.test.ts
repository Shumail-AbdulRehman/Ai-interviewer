import assert from "node:assert/strict";
import { test } from "node:test";
import type { MarkingResult, PointStatus } from "../src/viva/contracts/marking.js";
import { CONNECTION_LOST } from "../src/viva/jobs/completeAttempt.js";
import { markAttempt, type MarkAttemptDeps } from "../src/viva/marking/markAttempt.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const guide = { topics: buildTopicGuide().topics.filter(topic => topic.kind === "core") };
type Attempt = NonNullable<Awaited<ReturnType<MarkAttemptDeps["db"]["assignmentInterviewAttempt"]["findUnique"]>>>;

/** Marks an interview that stopped after these topics. An answer of null means that the question was not answered. */
async function mark(answers: (string | null)[], points: PointStatus[][], failureCode: string | null) {
  const messages: Attempt["messages"] = [];
  const add = (role: "USER" | "ASSISTANT", topicId: string, content: string) => messages.push({
    sequence: messages.length + 1, role, kind: role === "USER" ? "ANSWER" : "QUESTION", content, topicId, move: null, timing: {},
  });
  answers.forEach((answer, index) => {
    const { id, openingQuestion } = guide.topics[index];
    add("ASSISTANT", id, openingQuestion);
    if (answer) add("USER", id, answer);
  });
  const result: MarkingResult = {
    schemaVersion: 4, summary: "Summary.",
    topics: answers.map((answer, index) => ({
      topicId: guide.topics[index].id, finding: "Finding.", confidence: "high", wrongStatements: [],
      points: guide.topics[index].understandingPoints.map((point, place) => {
        const status = points[index][place] ?? "not_shown";
        const text = messages.find(message => message.content === answer);
        return { pointId: point.id, status, correctedLater: false, evidence: status === "not_shown" ? [] : [{ answerSequence: text!.sequence, text: answer! }] };
      }),
    })),
  };
  const saved: Record<string, any>[] = [];
  await markAttempt({
    model: "fixture", now: () => new Date(0),
    ai: { responses: { async create() { return { output_text: JSON.stringify(result), status: "completed" }; } } },
    db: {
      assignmentInterviewAttempt: { async findUnique() {
        return { status: "COMPLETED", failureCode, assignmentSnapshot: { topicGuide: guide }, evaluation: { status: "PROCESSING", generation: 1, processingLeaseUntil: null }, messages };
      } },
      interviewEvaluation: { async updateMany({ data }) { saved.push(data); return { count: 1 }; } },
    },
  })({ attemptId: "attempt" });
  const { aiScore, scoreStatus, needsReview, reviewReasons } = saved[0];
  return { aiScore, scoreStatus, needsReview, reviewReasons };
}

const good = Array<PointStatus>(5).fill("shown_with_reasoning");
const flagged = { scoreStatus: "INCOMPLETE", needsReview: true, reviewReasons: ["connection_lost"] };

test("one good answer before the connection was lost is not pulled down by topics that were never asked", async () => {
  assert.ok(guide.topics.length > 2);
  assert.deepEqual(await mark(["My good explanation"], [good], CONNECTION_LOST), { aiScore: 10, ...flagged });
  const finished = await mark(["My good explanation"], [good], null);
  assert.ok(finished.aiScore < 10);
  assert.deepEqual([finished.scoreStatus, finished.needsReview, finished.reviewReasons], ["SCORED", false, []]);
});

test("a topic that was cut short counts only what was asked", async () => {
  assert.deepEqual(await mark(["My good explanation", null], [good, []], CONNECTION_LOST), { aiScore: 10, ...flagged });
  assert.deepEqual(await mark(["My good explanation", "A wrong idea"], [good, ["contradicted"]], CONNECTION_LOST), { aiScore: 5, ...flagged });
});

test("without any answer there is no mark, and the teacher is still told", async () => {
  assert.deepEqual(await mark([null], [[]], CONNECTION_LOST), { aiScore: null, ...flagged });
});
