import assert from "node:assert/strict";
import { test } from "node:test";
import type { CoverageStatus, PointUpdate } from "../src/viva/contracts/coverage.js";
import type { TurnIntent } from "../src/viva/contracts/liveTurn.js";
import {
  answeringFollowUp, decideTurn, initialState, nextStep, planReply, recordQuestion, recordUpdates, replayAnswer,
  type InterviewState, type InterviewStep, type TurnDecision,
} from "../src/viva/live/policy.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const { topics } = buildTopicGuide();
const guide = { topics: topics.slice(0, 3) };
const pointsOf = (topicId: string) => guide.topics.find(topic => topic.id === topicId)!.understandingPoints.map(point => point.id);

type Reply = { intent?: TurnIntent; updates?: Record<string, CoverageStatus>; failed?: true };
type Asked = { topicId: string; target?: string; kind: InterviewStep["kind"]; atSec: number };
const statusList = (updates: Record<string, CoverageStatus> = {}): PointUpdate[] => Object.entries(updates).map(([id, status]) => ({ id, status }));

/** Run a whole interview. `student` answers each question; every turn takes 25 seconds. */
function interview(student: (question: Asked, count: number) => Reply, secondsPerTurn = 25) {
  let state = initialState(guide);
  let step = nextStep(state, 0);
  let elapsedSec = 0;
  const asked: Asked[] = [];
  const decisions: TurnDecision[] = [];
  while (step.kind !== "close") {
    const target = "targetPointId" in step ? step.targetPointId : undefined;
    const question: Asked = { topicId: step.topicId, target, kind: step.kind, atSec: elapsedSec };
    asked.push(question);
    assert.ok(asked.length < 60, "the interview did not end");
    state = recordQuestion(state, step.topicId, {
      source: step.kind === "open_topic" ? "opener" : "live", targetPointId: target, ...(step.kind === "revisit" && { revisit: true }),
      ...(step.kind === "follow_up" && state.revisiting && { revisit: true }),
    }, elapsedSec);
    elapsedSec += secondsPerTurn;
    const reply = student(question, asked.length);
    const decision = decideTurn(state, {
      topicId: step.topicId, elapsedSec, intent: reply.intent ?? "answer",
      result: reply.failed ? { verdict: null, move: null } : { verdict: "partly", move: "target_gap", updates: statusList(reply.updates) },
    });
    decisions.push(decision);
    state = decision.state;
    if ("step" in decision) step = decision.step;
    else if (decision.action === "easier") step = { kind: "follow_up", topicId: step.topicId };
  }
  return { asked, decisions, state, elapsedSec };
}

test("a strong student who explains everything finishes early with one question per topic", () => {
  const { asked, state, elapsedSec } = interview(({ topicId }) => ({ updates: Object.fromEntries(pointsOf(topicId).map(id => [id, "met"])) }));
  assert.deepEqual(asked.map(question => question.kind), ["open_topic", "open_topic", "open_topic"]);
  assert.ok(Object.values(state.topics).every(topic => topic.ended === "covered"));
  assert.ok(elapsedSec < state.budget.targetSec);
});

test("an average student gets at least three questions on a half-understood topic and one return visit", () => {
  const { asked, state } = interview(({ topicId, target, kind }) => {
    const [first, second, ...rest] = pointsOf(topicId);
    if (topicId !== guide.topics[0].id) return { updates: Object.fromEntries(pointsOf(topicId).map(id => [id, "met"])) };
    if (kind === "open_topic") return { updates: { [first]: "met", [second]: "partly" } };
    if (kind === "revisit") return { updates: { [second]: "met" } };
    return rest.includes(target!) ? { updates: { [target!]: "met" } } : {};
  });
  const halfUnderstood = asked.filter(question => question.topicId === guide.topics[0].id);
  assert.ok(halfUnderstood.filter(question => question.kind !== "revisit").length >= 3);
  const visits = asked.filter(question => question.kind === "revisit");
  // Two questions about the weak point during the first visit, and one more on the way back.
  assert.equal(visits.length, 1);
  assert.equal(state.topics[guide.topics[0].id].record.points[pointsOf(guide.topics[0].id)[1]].asked, 3);
});

test("a half answer that stops improving is left, then revisited before the interview closes", () => {
  const [half] = guide.topics;
  const [, second] = pointsOf(half.id);
  const { asked } = interview(({ topicId, kind }) => {
    if (topicId !== half.id) return { updates: Object.fromEntries(pointsOf(topicId).map(id => [id, "met"])) };
    return kind === "open_topic" ? { updates: { [second]: "partly" } } : kind === "revisit" ? { updates: { [second]: "met" } } : {};
  });
  assert.deepEqual(asked.map(({ topicId, target, kind }) => [topicId, target, kind]), [
    [half.id, undefined, "open_topic"], [half.id, second, "follow_up"],
    [half.id, pointsOf(half.id)[0], "follow_up"], [half.id, pointsOf(half.id)[2], "follow_up"],
    [guide.topics[1].id, undefined, "open_topic"], [guide.topics[2].id, undefined, "open_topic"],
    [half.id, second, "revisit"],
  ]);
});

test("a weak student is never asked about one point more than twice and the interview still ends in time", () => {
  const { asked, elapsedSec, state } = interview(() => ({}));
  const counts = new Map<string, number>();
  for (const { target } of asked) if (target) counts.set(target, (counts.get(target) ?? 0) + 1);
  assert.ok([...counts.values()].every(count => count <= 2));
  assert.ok(elapsedSec <= state.budget.softCloseSec + 25);
  assert.deepEqual(new Set(asked.map(question => question.topicId)), new Set(guide.topics.map(topic => topic.id)));
});

test("a stuck student gets an easier question, then moves on kindly and is not brought back", () => {
  const { asked, decisions, state } = interview(({ topicId }) => topicId === guide.topics[0].id
    ? { intent: "dont_know" } : { updates: Object.fromEntries(pointsOf(topicId).map(id => [id, "met"])) });
  assert.deepEqual(decisions.slice(0, 2).map(decision => decision.action), ["easier", "reassure_next"]);
  assert.equal(state.topics[guide.topics[0].id].ended, "stuck");
  assert.equal(asked.filter(question => question.topicId === guide.topics[0].id).length, 2);
});

test("one reply failure never changes the topic, and two in a row end it as a fault", () => {
  let failures = 0;
  const { asked, decisions, state } = interview(({ topicId }) => {
    if (topicId === guide.topics[0].id) { failures++; return { failed: true }; }
    return { updates: Object.fromEntries(pointsOf(topicId).map(id => [id, "met"])) };
  });
  assert.equal(failures, 2);
  const [first, second] = decisions;
  assert.ok("step" in first && first.step.kind === "follow_up" && first.step.topicId === guide.topics[0].id);
  assert.equal(first.topicEnd, undefined);
  assert.ok("step" in second && second.step.kind === "open_topic");
  assert.equal(second.topicEnd, "fault");
  assert.equal(state.topics[guide.topics[0].id].ended, "fault");
  assert.equal(asked[1].target, pointsOf(guide.topics[0].id)[0]);
});

test("a usable reply between two failures keeps the topic open", () => {
  const { decisions } = interview(({ topicId }, count) => topicId === guide.topics[0].id && count !== 2
    ? { failed: true } : { updates: {} });
  assert.deepEqual(decisions.slice(0, 3).map(decision => decision.topicEnd), [undefined, undefined, undefined]);
});

test("a slow topic leaves the others their share of the time", () => {
  const { asked } = interview(({ target }) => target ? { updates: { [target]: "partly" } } : {}, 90);
  assert.deepEqual([...new Set(asked.map(question => question.topicId))], guide.topics.map(topic => topic.id));
});

test("the model hears which points are open and when nothing new should end the topic", () => {
  const [topic] = guide.topics;
  const opened = recordQuestion(initialState(guide), topic.id, { source: "opener" }, 0);
  assert.deepEqual(planReply(opened, topic.id, 20), { mayFollowUp: true, targets: pointsOf(topic.id), lastChance: false });
  assert.equal(planReply(opened, topic.id, opened.budget.softCloseSec).mayFollowUp, false);
});

test("the model's point is used only while it is open, and a wish to move on is refused while points are open", () => {
  const [topic] = guide.topics;
  const [a, b, c] = pointsOf(topic.id);
  const state = recordQuestion(initialState(guide), topic.id, { source: "opener" }, 0);
  const decide = (move: "ask_why" | "next_topic", targetPointId?: string) => decideTurn(state, {
    topicId: topic.id, elapsedSec: 20, intent: "answer",
    result: { verdict: "partly", move, targetPointId, updates: [{ id: a, status: "met" }] },
  });
  const target = (decision: TurnDecision) => "step" in decision && decision.step.kind === "follow_up" ? decision.step.targetPointId : undefined;
  assert.equal(target(decide("ask_why", c)), c);
  assert.equal(target(decide("ask_why", a)), b);
  assert.equal(target(decide("ask_why", "made-up")), b);
  assert.equal(target(decide("next_topic")), b);
});

test("replaying stored messages rebuilds the same state as the live interview", () => {
  const [topic] = guide.topics;
  const [a, b] = pointsOf(topic.id);
  let live: InterviewState = { ...initialState(guide), language: "en" };
  let replayed = live;
  const details = { source: "live", targetPointId: b } as const;
  live = recordQuestion(live, topic.id, { source: "opener" }, 0);
  replayed = recordQuestion(replayed, topic.id, { source: "opener" }, 0);
  const updates: PointUpdate[] = [{ id: a, status: "met", note: "search stops" }];

  // Live, the updates arrive after the next question has been chosen.
  const followUp = answeringFollowUp(live, topic.id);
  live = decideTurn(live, { topicId: topic.id, elapsedSec: 20, intent: "answer", result: { verdict: "partly", move: "target_gap", targetPointId: b } }).state;
  live = recordQuestion(live, topic.id, details, 20);
  live = recordUpdates(live, topic.id, updates, followUp);
  live = decideTurn(live, { topicId: topic.id, elapsedSec: 40, intent: "dont_know" }).state;

  const answered = { judged: true, leftTopic: false, processQuestion: false };
  replayed = replayAnswer(replayed, topic.id, { ...answered, intent: "answer", elapsedSec: 20, details: { pointUpdates: updates } });
  replayed = recordQuestion(replayed, topic.id, details, 20);
  replayed = replayAnswer(replayed, topic.id, { ...answered, intent: "dont_know", elapsedSec: 40, details: {} });
  assert.deepEqual(replayed, live);
});

test("an interview stored under the old limits resumes, even one past a new limit", () => {
  let state = initialState(guide);
  for (let question = 0; question < 9; question++) {
    state = recordQuestion(state, guide.topics[0].id, {}, question * 60);
    state = replayAnswer(state, guide.topics[0].id, {
      intent: "answer", elapsedSec: question * 60 + 30, details: {}, judged: true, leftTopic: false, processQuestion: false,
    });
  }
  const step = nextStep(state, 480);
  assert.ok(step.kind === "open_topic" && step.topicId === guide.topics[1].id);
  assert.equal(nextStep(state, 700).kind, "close");
});
