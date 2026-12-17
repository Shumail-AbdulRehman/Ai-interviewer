import assert from "node:assert/strict";
import { test } from "node:test";
import type { CoverageStatus } from "../src/viva/contracts/coverage.js";
import { EXTENDED_BUDGET } from "../src/viva/live/interviewBudget.js";
import { decideTurn, giveMoreTime, initialState, nextStep, recordQuestion, replayAnswer, shouldClose, type InterviewState } from "../src/viva/live/policy.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const all = buildTopicGuide();
const guide = { topics: [all.topics[0], all.topics[1], all.topics[4]] };
const [first, second, extra] = guide.topics;
const ids = (index: number) => guide.topics[index].understandingPoints.map(point => point.id);
const points = (index: number, status: CoverageStatus) => ids(index).map(id => ({ id, status }));

/** Ask a topic's first question and answer it. */
function answer(state: InterviewState, index: number, updates: { id: string; status: CoverageStatus }[], elapsedSec = 60) {
  const asked = recordQuestion(state, guide.topics[index].id, { source: "opener" }, elapsedSec - 20);
  return decideTurn(asked, { topicId: guide.topics[index].id, elapsedSec, intent: "answer", result: { verdict: "partly", move: "target_gap", updates } }).state;
}
const end = initialState(guide).budget.targetSec;

test("an interview that covered what matters ends as planned", () => {
  const done = answer(answer(initialState(guide), 0, points(0, "met")), 1, points(1, "met"), 120);
  const onExtra = recordQuestion(done, extra.id, { source: "opener" }, end - 10);
  assert.equal(giveMoreTime(onExtra, end), onExtra);
});

test("a core topic nobody opened, or one that is half answered, gives more time once", () => {
  const unopened = answer(initialState(guide), 0, points(0, "met"));
  const half = answer(answer(initialState(guide), 0, points(0, "met")), 1, [{ id: ids(1)[0], status: "partly" }], 120);
  for (const state of [unopened, half]) {
    assert.equal(giveMoreTime(state, end - 1), state);
    const longer = giveMoreTime(state, end);
    assert.deepEqual([longer.extended, longer.budget, longer.oneMinuteNoticeGiven], [true, EXTENDED_BUDGET, false]);
    assert.equal(giveMoreTime(longer, 880), longer);
    assert.equal(shouldClose(longer, 899), false);
    assert.equal(shouldClose(longer, 900), true);
  }
  assert.equal(nextStep(giveMoreTime(unopened, end), end).kind, "open_topic");
});

test("topics the student could not answer at all give no more time", () => {
  let state = initialState(guide);
  for (const index of [0, 1]) {
    const { id } = guide.topics[index];
    state = recordQuestion(state, id, { source: "opener" });
    for (const source of ["easier", "repeat"] as const) {
      state = decideTurn(state, { topicId: id, elapsedSec: 50, intent: "dont_know" }).state;
      if (source === "easier") state = recordQuestion(state, id, { source });
    }
    assert.equal(state.topics[id].ended, "stuck");
  }
  assert.equal(giveMoreTime(state, end), state);
});

test("the extra minutes also go to points that were left out for lack of time, and never to extra topics", () => {
  // The first topic used up its share with two of its points never asked about.
  let state = answer(initialState(guide), 0, [{ id: ids(0)[0], status: "met" }], 30);
  state = recordQuestion(state, first.id, { source: "live", targetPointId: ids(0)[1] }, 40);
  state = decideTurn(state, { topicId: first.id, elapsedSec: 290, intent: "answer", result: { verdict: "partly", move: "target_gap", updates: [] } }).state;
  assert.equal(state.topics[first.id].ended, "time");
  state = answer(state, 1, points(1, "met"), end - 5);
  const step = nextStep(giveMoreTime(state, end), end);
  assert.deepEqual(step, { kind: "revisit", topicId: first.id, targetPointId: ids(0)[2] });
  let longer = giveMoreTime(state, end);
  longer = recordQuestion(longer, first.id, { source: "prepared", targetPointId: ids(0)[2], revisit: true }, end + 5);
  const done = decideTurn(longer, { topicId: first.id, elapsedSec: end + 30, intent: "answer", result: { verdict: "understood_with_reason", move: "next_topic", updates: points(0, "met") } });
  assert.ok("step" in done && done.step.kind === "close");
  assert.equal(second.kind, "core");
});

test("a reconnect gives the same longer plan again", () => {
  const state = recordQuestion(initialState(guide), first.id, { source: "opener" }, 0);
  const replayed = replayAnswer(state, first.id, {
    intent: "answer", elapsedSec: end + 10, details: { extended: true }, judged: true, leftTopic: false, processQuestion: false,
  });
  assert.deepEqual([replayed.extended, replayed.budget], [true, EXTENDED_BUDGET]);
});
