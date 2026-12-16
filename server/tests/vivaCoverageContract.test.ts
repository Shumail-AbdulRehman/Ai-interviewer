import assert from "node:assert/strict";
import { test } from "node:test";
import { readConfig } from "../src/config/env.js";
import { readAnswerDetails, readPointUpdates, readQuestionDetails } from "../src/viva/contracts/coverage.js";
import { examinerDecisionSchema } from "../src/viva/contracts/liveTurn.js";

test("point updates keep known points and drop unknown ones", () => {
  assert.deepEqual(readPointUpdates([
    { id: "a", status: "partly", note: "  search stops early  " }, { id: "made-up", status: "met" }, { id: "b", status: "met", extra: 1 },
  ], ["a", "b"]), [{ id: "a", status: "partly", note: "search stops early" }, { id: "b", status: "met" }]);
  assert.deepEqual(readPointUpdates([], ["a"]), []);
});

test("an unknown status or a value that is not a list is rejected", () => {
  for (const value of [[{ id: "a", status: "great" }], { id: "a", status: "met" }, "met", null]) {
    assert.equal(readPointUpdates(value, ["a"]), null);
  }
});

test("the decision line needs a verdict and a move, and defaults the rest", () => {
  assert.deepEqual(examinerDecisionSchema.parse({ verdict: "partly", move: "target_gap" }), {
    intent: "answer", verdict: "partly", move: "target_gap", target: "", gap: "",
  });
  assert.equal(examinerDecisionSchema.parse({ verdict: "partly", move: "ask_why", gap: "x".repeat(400) }).gap.length, 120);
  assert.equal(examinerDecisionSchema.safeParse({ verdict: "excellent", move: "ask_why" }).success, false);
});

test("details from before this change read as empty, and one bad field does not lose the others", () => {
  const before = { speechEndAt: 1, committedAt: 2, speculative: false, fallbackUsed: true, batchSttFallback: false };
  assert.deepEqual(Object.values(readAnswerDetails(before)).filter(value => value !== undefined), []);
  assert.deepEqual(readAnswerDetails(null), {});
  assert.deepEqual(readQuestionDetails(undefined), {});
  const details = readAnswerDetails({ ...before, endedBy: "shouted", topicEnd: "time", waitMs: 600 });
  assert.equal(details.endedBy, undefined);
  assert.equal(details.topicEnd, "time");
  assert.equal(details.waitMs, 600);
  assert.deepEqual(readQuestionDetails({ source: "prepared", targetPointId: "a", revisit: true }),
    { source: "prepared", targetPointId: "a", revisit: true });
});

test("settings use the agreed waits and refuse a shorter wait above a longer one", () => {
  const config = readConfig({});
  assert.deepEqual(
    [config.VIVA_WAIT_FINISHED_MS, config.VIVA_WAIT_UNSURE_MS, config.VIVA_WAIT_UNFINISHED_MS, config.VIVA_WAIT_MAX_MS,
      config.VIVA_REPLY_SLOW_MS, config.VIVA_REPLY_TIMEOUT_MS, config.ELEVENLABS_STT_LANGUAGE],
    [600, 1_200, 2_500, 4_000, 1_500, 4_000, "ur"],
  );
  assert.throws(() => readConfig({ VIVA_WAIT_FINISHED_MS: "5000" }), /VIVA_WAIT_FINISHED_MS must not exceed/);
  assert.throws(() => readConfig({ VIVA_REPLY_SLOW_MS: "4500" }), /VIVA_REPLY_SLOW_MS must not exceed/);
});
