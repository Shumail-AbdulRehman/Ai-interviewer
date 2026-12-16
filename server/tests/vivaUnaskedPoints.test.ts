import assert from "node:assert/strict";
import { test } from "node:test";
import type { TopicEndReason } from "../src/viva/contracts/coverage.js";
import { modelMarkingResultSchema, type MarkingResult, type PointStatus } from "../src/viva/contracts/marking.js";
import { markAttempt, type MarkAttemptDeps } from "../src/viva/marking/markAttempt.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const source = buildTopicGuide();
const guide = { topics: source.topics.filter(topic => topic.kind === "core").slice(0, 3) };
const [first, second, third] = guide.topics;

type Attempt = NonNullable<Awaited<ReturnType<MarkAttemptDeps["db"]["assignmentInterviewAttempt"]["findUnique"]>>>;

/** The linked interview's shape: one topic covered, one that ended early, one covered. */
async function mark({ topicEnd, statuses, targeted = [], status = "COMPLETED" }: {
  topicEnd?: TopicEndReason; statuses: PointStatus[]; targeted?: string[]; status?: "COMPLETED" | "TECHNICAL_FAILURE";
}) {
  const messages: Attempt["messages"] = [];
  const add = (role: "USER" | "ASSISTANT", topicId: string, content: string, timing: object | null) => messages.push({
    sequence: messages.length + 1, role, kind: role === "USER" ? "ANSWER" : "QUESTION", content, topicId, move: null, timing: timing as never,
  });
  for (const topic of guide.topics) {
    const early = topic === second;
    add("ASSISTANT", topic.id, topic.openingQuestion, { source: "opener" });
    add("USER", topic.id, `My explanation of ${topic.id}`, early && !targeted.length && topicEnd ? { topicEnd } : {});
    if (early) for (const targetPointId of targeted) {
      add("ASSISTANT", topic.id, "Why is that?", { source: "live", targetPointId });
      add("USER", topic.id, "Something else", topicEnd ? { topicEnd } : {});
    }
  }
  const answerOf = (topicId: string) => messages.find(message => message.role === "USER" && message.topicId === topicId)!;
  const result: MarkingResult = {
    schemaVersion: 4, summary: "Summary.",
    topics: guide.topics.map(topic => ({
      topicId: topic.id, finding: "Finding.", confidence: "high", wrongStatements: [],
      points: topic.understandingPoints.map((point, index) => {
        const pointStatus = topic === second ? statuses[index] : "shown_with_reasoning";
        return {
          pointId: point.id, status: pointStatus, correctedLater: false,
          evidence: pointStatus === "not_shown" ? [] : [{ answerSequence: answerOf(topic.id).sequence, text: answerOf(topic.id).content }],
        };
      }),
    })),
  };
  const saved: Record<string, unknown>[] = [];
  await markAttempt({
    model: "fixture", now: () => new Date(0),
    ai: { responses: { async create() { return { output_text: JSON.stringify(result), status: "completed" }; } } },
    db: {
      assignmentInterviewAttempt: { async findUnique() {
        return { status, assignmentSnapshot: { topicGuide: guide }, evaluation: { status: "PROCESSING", generation: 1, processingLeaseUntil: null }, messages };
      } },
      interviewEvaluation: { async updateMany({ data }) { saved.push(data as Record<string, unknown>); return { count: 1 }; } },
    },
  })({ attemptId: "attempt" });
  const { aiScore, scoreStatus, reviewReasons, result: stored } = saved[0];
  const points = (stored as MarkingResult).topics.find(topic => topic.topicId === second.id)!.points.map(point => point.status);
  return { aiScore, scoreStatus, reviewReasons, points };
}

const half: PointStatus[] = ["shown_with_reasoning", "not_shown", "not_shown"];
const nothing: PointStatus[] = ["not_shown", "not_shown", "not_shown"];

test("a fault before two points were asked costs nothing and is flagged for the teacher", async () => {
  assert.deepEqual(await mark({ topicEnd: "fault", statuses: half }), {
    aiScore: 10, scoreStatus: "SCORED", reviewReasons: ["interviewer_fault"], points: ["shown_with_reasoning", "not_asked", "not_asked"],
  });
});

test("running out of time also costs nothing for points never asked, without a review flag", async () => {
  assert.deepEqual(await mark({ topicEnd: "time", statuses: half }), {
    aiScore: 10, scoreStatus: "SCORED", reviewReasons: [], points: ["shown_with_reasoning", "not_asked", "not_asked"],
  });
});

test("a point that was asked about and not shown still counts", async () => {
  const { aiScore, points } = await mark({ topicEnd: "time", statuses: half, targeted: [second.understandingPoints[1].id] });
  assert.deepEqual([aiScore, points], [8.5, ["shown_with_reasoning", "not_shown", "not_asked"]]);
});

test("a student who was stuck, or an interview from before end reasons, is marked as before", async () => {
  for (const topicEnd of ["stuck", "plateau", "limit", "covered", undefined] as const) {
    assert.deepEqual(await mark({ topicEnd, statuses: half }), { aiScore: 8.5, scoreStatus: "SCORED", reviewReasons: [], points: half });
  }
});

test("a topic with nothing left to judge is left out after a fault, and counts like an unasked topic after time", async () => {
  assert.equal((await mark({ topicEnd: "fault", statuses: nothing })).aiScore, 10);
  assert.equal((await mark({ topicEnd: "time", statuses: nothing })).aiScore, 6.5);
});

test("the marking model cannot return not_asked", () => {
  const point = { pointId: first.understandingPoints[0].id, correctedLater: false, evidence: [] };
  const result = (status: string) => ({
    schemaVersion: 4, summary: "S", topics: [{ topicId: third.id, points: [{ ...point, status }], wrongStatements: [], finding: "F", confidence: "high" }],
  });
  assert.equal(modelMarkingResultSchema.safeParse(result("not_shown")).success, true);
  assert.equal(modelMarkingResultSchema.safeParse(result("not_asked")).success, false);
});
