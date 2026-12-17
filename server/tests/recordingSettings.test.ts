import assert from "node:assert/strict";
import { test } from "node:test";
import { readConfig } from "../src/config/env.js";

test("recording is off until it is turned on, and sound is kept for 90 days", () => {
  const { VIVA_RECORD_AUDIO, VIVA_RECORDING_DAYS } = readConfig({});
  assert.equal(VIVA_RECORD_AUDIO, false);
  assert.equal(VIVA_RECORDING_DAYS, 90);
  assert.equal(readConfig({ VIVA_RECORD_AUDIO: "true" }).VIVA_RECORD_AUDIO, true);
  assert.equal(readConfig({ VIVA_RECORDING_DAYS: "30" }).VIVA_RECORDING_DAYS, 30);
});

test("a number of days that makes no sense stops the start", () => {
  for (const days of ["0", "-1", "1.5", "366", "soon", ""]) assert.throws(() => readConfig({ VIVA_RECORDING_DAYS: days }), days);
});
