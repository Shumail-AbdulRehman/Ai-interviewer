import assert from "node:assert/strict";
import { test } from "node:test";
import { readConfig } from "../src/config/env.js";
import { readAnswerDetails, readQuestionDetails } from "../src/viva/contracts/coverage.js";

test("a stored question keeps at which step it was made simpler", () => {
  for (const simplified of [1, 2, 3]) assert.deepEqual(readQuestionDetails({ source: "repeat", simplified }), { source: "repeat", simplified });
  for (const simplified of [0, 4, 1.5, "2", null]) assert.equal("simplified" in readQuestionDetails({ source: "repeat", simplified }) && readQuestionDetails({ source: "repeat", simplified }).simplified !== undefined, false, String(simplified));
  assert.equal(readQuestionDetails({ source: "repeat", simplified: 9 }).source, "repeat");
});

test("a stored answer says when the interview had more time, and an old one reads as before", () => {
  assert.equal(readAnswerDetails({ extended: true }).extended, true);
  assert.equal(readAnswerDetails({ extended: "yes" }).extended, undefined);
  assert.equal(readAnswerDetails({ topicEnd: "time" }).topicEnd, "time");
  assert.equal(readAnswerDetails({ topicEnd: "time" }).extended, undefined);
});

test("the voice can be a little slower, but never faster or very slow", () => {
  assert.equal(readConfig({}).VIVA_SPEECH_RATE, 0.9);
  assert.equal(readConfig({ VIVA_SPEECH_RATE: "" }).VIVA_SPEECH_RATE, 0.9);
  assert.equal(readConfig({ VIVA_SPEECH_RATE: "0.85" }).VIVA_SPEECH_RATE, 0.85);
  for (const VIVA_SPEECH_RATE of ["0.7", "1.1", "slow"]) assert.throws(() => readConfig({ VIVA_SPEECH_RATE }), VIVA_SPEECH_RATE);
});
