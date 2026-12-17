import assert from "node:assert/strict";
import { test } from "node:test";
import type { TurnIntent } from "../src/viva/contracts/liveTurn.js";
import { decideTurn, initialState, nextStep, recordQuestion, replayAnswer, type InterviewState } from "../src/viva/live/policy.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const guide = buildTopicGuide();
const [first, second] = guide.topics;
const opened = () => recordQuestion(initialState(guide), first.id, { source: "opener" }, 0);
const decide = (state: InterviewState, intent: TurnIntent) => decideTurn(state, { topicId: state.activeTopicId!, elapsedSec: state.elapsedSec + 5, intent });
const reworded = (state: InterviewState, step: 1 | 2 | 3) => recordQuestion(state, first.id, { source: "repeat", simplified: step });

test("three requests give three steps, and the fourth moves on", () => {
  let state = opened();
  for (const step of [1, 2, 3] as const) {
    const decision = decide(state, "clarify_request");
    assert.ok(decision.action === "rephrase" && decision.simplerStep === step);
    state = reworded(decision.state, step);
    assert.equal(state.topics[first.id].questionsAsked, 1);
    assert.equal(state.topics[first.id].record.dontKnow, 0);
  }
  const last = decide(state, "clarify_request");
  assert.equal(last.action, "reassure_next");
  assert.ok("step" in last && last.step.kind === "open_topic" && last.step.topicId === second.id);
  assert.equal(last.state.topics[first.id].record.dontKnow, 0);
});

test("asking for help leaves the chances after I don't know unchanged", () => {
  let state = opened();
  for (const step of [1, 2] as const) state = reworded(decide(state, "clarify_request").state, step);
  assert.equal(decide(state, "dont_know").action, "easier");
});

test("a new question starts again with the first step", () => {
  const state = recordQuestion(reworded(decide(opened(), "clarify_request").state, 1), first.id, { source: "live" });
  const decision = decide(state, "clarify_request");
  assert.ok(decision.action === "rephrase" && decision.simplerStep === 1);
});

test("a reconnect goes on with the next step", () => {
  const live = reworded(decide(opened(), "clarify_request").state, 1);
  const replayed = reworded(replayAnswer(opened(), first.id, {
    intent: "clarify_request", elapsedSec: 5, details: {}, judged: true, leftTopic: false, processQuestion: false,
  }), 1);
  assert.deepEqual(replayed.topics, live.topics);
  const next = decide(replayed, "clarify_request");
  assert.ok(next.action === "rephrase" && next.simplerStep === 2);
});

test("a student's own topic order is followed", () => {
  const order = [guide.topics[2].id, ...guide.topics.filter((_, index) => index !== 2).map(topic => topic.id)];
  const state = initialState(guide, undefined, order);
  assert.deepEqual(state.topicOrder, order);
  assert.deepEqual(nextStep(state, 0), { kind: "open_topic", topicId: order[0] });
});
