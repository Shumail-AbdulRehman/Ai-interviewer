import assert from "node:assert/strict";
import { test } from "node:test";
import type { TurnIntent } from "../src/viva/contracts/liveTurn.js";
import {
  decideTurn, initialState, nextStep, recordQuestion, shouldClose, type InterviewState, type InterviewTurn,
} from "../src/viva/live/policy.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const guide = buildTopicGuide();
const [first, second] = guide.topics;
const extra = guide.topics.find(topic => topic.kind === "extra")!;
const opened = (atSec = 0) => recordQuestion(initialState(guide), first.id, { source: "opener" }, atSec);
const decide = (state: InterviewState, intent: TurnIntent, turn: Partial<InterviewTurn> = {}) =>
  decideTurn(state, { topicId: state.activeTopicId!, elapsedSec: state.elapsedSec + 5, intent, ...turn });

test("core topics come before extras and each group keeps guide order", () => {
  const mixed = { topics: [extra, ...guide.topics.filter(topic => topic !== extra)] };
  assert.deepEqual(initialState(mixed).topicOrder, guide.topics.map(topic => topic.id));
  assert.deepEqual(nextStep(initialState(mixed), 0), { kind: "open_topic", topicId: first.id });
});

test("extras open only after every core topic", () => {
  let state = initialState(guide);
  for (const topic of guide.topics.filter(topic => topic.kind === "core")) {
    state = recordQuestion(state, topic.id, { source: "opener" }, state.elapsedSec);
    const decision = decide(state, "answer", { result: {
      verdict: "understood_with_reason", move: "next_topic", updates: topic.understandingPoints.map(({ id }) => ({ id, status: "met" })),
    } });
    state = decision.state;
  }
  assert.deepEqual(nextStep(state, state.elapsedSec), { kind: "open_topic", topicId: extra.id });
});

test("no new topic opens after the planned time, and the open one may finish in the grace minute", () => {
  const state = opened(600);
  const { targetSec, softCloseSec } = state.budget;
  const grace = { ...state, topicStartedAtSec: targetSec - 5 };
  assert.equal(nextStep(grace, targetSec + 5).kind, "follow_up");
  const skipped = decide(grace, "skip_request", { elapsedSec: targetSec + 5 });
  assert.ok("step" in skipped && skipped.step.kind === "close");
  assert.equal(shouldClose(state, softCloseSec - 1), false);
  assert.equal(shouldClose(state, softCloseSec), true);
  assert.equal(nextStep(grace, softCloseSec).kind, "close");
});

test("an answer at the soft close is recorded and ends the interview for time", () => {
  const state = opened();
  const decision = decide(state, "answer", { elapsedSec: state.budget.softCloseSec, result: { verdict: "partly", move: "target_gap", updates: [] } });
  assert.equal(decision.topicEnd, "time");
  assert.ok("step" in decision && decision.step.kind === "close");
  assert.equal(decision.state.closing, true);
});

test("a topic has at most six questions", () => {
  let state = opened();
  for (let question = 2; question <= 6; question++) {
    state = recordQuestion(state, first.id, { source: "live" }, question);
  }
  const decision = decide(state, "answer", { result: { verdict: "partly", move: "target_gap", updates: [] } });
  assert.equal(decision.topicEnd, "limit");
  assert.ok("step" in decision && decision.step.kind === "open_topic" && decision.step.topicId === second.id);
});

const intentActions: [TurnIntent, string][] = [
  ["repeat_request", "repeat"], ["clarify_request", "rephrase"], ["think_time", "grant_time"],
  ["asks_examiner", "decline_and_reask"], ["unclear", "ask_again"], ["dont_know", "easier"], ["skip_request", "reassure_next"],
];
for (const [intent, action] of intentActions) {
  test(`${intent} leads to ${action} and does not use up a question`, () => {
    const state = opened();
    const decision = decide(state, intent);
    assert.equal(decision.action, action);
    assert.equal(decision.state.topics[first.id].questionsAsked, 1);
    assert.equal(decision.topicEnd, intent === "skip_request" ? "stuck" : undefined);
  });
}

test("a process question gets a factual reply", () => {
  assert.equal(decide(opened(), "asks_examiner", { processQuestion: true }).action, "process_reply");
});

test("extra time is granted once per question, and a new question can have it again", () => {
  const once = decide(opened(), "think_time");
  assert.ok(once.action === "grant_time" && once.silenceWindowSec === 30);
  const twice = decide(once.state, "think_time");
  assert.ok(twice.action === "grant_time" && twice.silenceWindowSec === null);
  const next = decide(recordQuestion(twice.state, first.id, { source: "live" }), "think_time");
  assert.ok(next.action === "grant_time" && next.silenceWindowSec === 30);
});

test("a third repeat, a second unclear answer or a second confusion moves on from a struggling student", () => {
  let state = opened();
  for (const expected of ["repeat", "repeat", "reassure_next"]) {
    const decision = decide(state, "repeat_request");
    assert.equal(decision.action, expected);
    state = decision.state;
  }
  const unclear = decide(opened(), "unclear");
  assert.equal(decide(unclear.state, "unclear").action, "reassure_next");
  assert.equal(decide(decide(unclear.state, "think_time").state, "unclear").action, "ask_again");
  assert.equal(decide(decide(opened(), "clarify_request").state, "clarify_request").action, "easier");
});

test("after the easier question, another I don't know moves on", () => {
  const easier = recordQuestion(decide(opened(), "dont_know").state, first.id, { source: "easier" });
  const decision = decide(easier, "dont_know");
  assert.equal(decision.action, "reassure_next");
  assert.equal(decision.topicEnd, "stuck");
  assert.ok("step" in decision && decision.step.kind === "open_topic" && decision.step.topicId === second.id);
});

test("the one-minute notice is given once", () => {
  const state = opened();
  const at = state.budget.softCloseSec - 55;
  const noticed = decide(state, "repeat_request", { elapsedSec: at });
  assert.equal(noticed.one_minute_notice, true);
  assert.equal(decide(noticed.state, "repeat_request", { elapsedSec: at + 5 }).one_minute_notice, false);
  assert.equal(decide(opened(), "repeat_request").one_minute_notice, false);
});

test("a request at the soft close ends the interview instead of being answered", () => {
  const state = opened();
  assert.equal(decide(state, "repeat_request", { elapsedSec: state.budget.softCloseSec }).action, "close");
});

test("the examiner follows the student's last detected language", () => {
  const urdu = decide(opened(), "repeat_request", { detectedLanguage: "ur" });
  assert.equal(urdu.language, "ur");
  assert.equal(decide(urdu.state, "think_time").language, "ur");
  assert.equal(decide(urdu.state, "think_time", { detectedLanguage: "en" }).language, "en");
});

test("an unknown topic is rejected", () => {
  assert.throws(() => decideTurn(opened(), { topicId: "other", elapsedSec: 1, intent: "answer" }), RangeError);
});
