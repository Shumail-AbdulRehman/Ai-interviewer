import assert from "node:assert/strict";
import { test } from "node:test";
import { percentile, stageDeltas } from "../scripts/latencySpike.js";

test("percentiles are absent for an empty sample", () => {
  assert.equal(percentile([], 0.5), undefined);
  assert.equal(percentile([], 0.95), undefined);
});

test("percentiles sort odd samples without mutating them", () => {
  const values = [100, 20, 40];
  assert.equal(percentile(values, 0.5), 40);
  assert.equal(percentile(values, 0.95), 94);
  assert.deepEqual(values, [100, 20, 40]);
});

test("percentiles interpolate even samples", () => {
  const values = [40, 10, 30, 20];
  assert.equal(percentile(values, 0.5), 25);
  assert.equal(percentile(values, 0.95), 38.5);
});

test("a single observation supplies both percentiles", () => {
  assert.equal(percentile([20], 0.5), 20);
  assert.equal(percentile([20], 0.95), 20);
});

test("invalid percentile fractions are rejected", () => {
  for (const fraction of [-0.1, 1.1, NaN]) {
    assert.throws(() => percentile([1], fraction), RangeError);
  }
});

test("stage deltas are absent when both timestamps are missing", () => {
  assert.deepEqual(stageDeltas({}), {
    speechToCommit: undefined,
    judgeToToken: undefined,
    judgeToHeader: undefined,
    ttsToAudio: undefined,
    commitToAudio: undefined,
    speechToAudio: undefined,
  });
});

test("missing commit or header leaves independent stage deltas intact", () => {
  assert.deepEqual(stageDeltas({
    speechEndAt: 30,
    judgeStartedAt: 0,
    firstTokenAt: 20,
    firstTtsTextAt: 40,
    firstAudioAt: 60,
  }), {
    speechToCommit: undefined,
    judgeToToken: 20,
    judgeToHeader: undefined,
    ttsToAudio: 20,
    commitToAudio: undefined,
    speechToAudio: 30,
  });
});

test("stage deltas preserve signed overlap and zero-duration stages", () => {
  assert.deepEqual(stageDeltas({
    speechEndAt: 40,
    committedAt: 100,
    judgeStartedAt: 10,
    firstTokenAt: 20,
    headerCompleteAt: 25,
    firstTtsTextAt: 30,
    firstAudioAt: 40,
  }), {
    speechToCommit: 60,
    judgeToToken: 10,
    judgeToHeader: 15,
    ttsToAudio: 10,
    commitToAudio: -60,
    speechToAudio: 0,
  });
  assert.equal(stageDeltas({ speechEndAt: 40, committedAt: 25 }).speechToCommit, -15);
});
