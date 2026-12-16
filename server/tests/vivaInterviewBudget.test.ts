import assert from "node:assert/strict";
import { test } from "node:test";
import { interviewBudget } from "../src/viva/live/interviewBudget.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const { topics } = buildTopicGuide();
const guideOf = (cores: number, extras: number) => ({
  topics: [...Array(cores).fill(topics[0]), ...Array(extras).fill(topics[4])].map((topic, index) => ({ ...topic, id: `topic-${index}` })),
});

test("three core topics plan 495 seconds, with a minute to finish and a 720-second hard stop", () => {
  assert.deepEqual(interviewBudget(guideOf(3, 0)), { targetSec: 495, softCloseSec: 555, hardCloseSec: 720 });
});

test("every guide stays between 5 and 11 planned minutes", () => {
  for (let cores = 0; cores <= 5; cores++) {
    for (let extras = 0; cores + extras <= 7; extras++) {
      const { targetSec, softCloseSec, hardCloseSec } = interviewBudget(guideOf(cores, extras));
      assert.ok(targetSec >= 300 && targetSec <= 660, `${cores} core and ${extras} extra topics plan ${targetSec} s`);
      assert.equal(softCloseSec, targetSec + 60);
      assert.ok(softCloseSec <= hardCloseSec);
      assert.equal(hardCloseSec, 720);
    }
  }
});

test("one topic is raised to five minutes and five core topics are capped at eleven", () => {
  assert.equal(interviewBudget(guideOf(1, 0)).targetSec, 300);
  assert.equal(interviewBudget(guideOf(5, 2)).targetSec, 660);
});
