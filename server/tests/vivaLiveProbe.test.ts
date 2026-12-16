import assert from "node:assert/strict";
import { test } from "node:test";
import { SAMPLE_RATE } from "../scripts/latencySpike.js";
import {
  addNoise, conditions, judgeCases, outputScripts, parseLimit, readManifest, renderReport, runProbe, type ProbeDeps, type Sample,
} from "../scripts/liveProbe.js";

const sample = (file: string, finished = true): Sample => ({ file, finished, language: "mixed", pcm: Buffer.alloc(SAMPLE_RATE * 2 * 2) });

function fakes() {
  const calls = { speech: 0, judge: 0, idle: 0 };
  const deps: ProbeDeps = {
    async speech() {
      calls.speech++;
      return {
        speechEndAt: 2_000, final: "मुझे नहीं पता tombstone", finalMs: 200,
        partials: [{ at: 1_900, text: "Tombstone", probability: 0.4 }, { at: 2_300, text: "Tombstone key", probability: 0.7 }, { at: 3_500, text: "Tombstone key.", probability: 0.95 }],
      };
    },
    async idle(keepAlive) { calls.idle++; return { keepAlive, survived: keepAlive, detail: keepAlive ? undefined : "closed" }; },
    async judge() { calls.judge++; return { firstTokenMs: 400, sentenceMs: 700, text: "You said it stays, why | is that?" }; },
  };
  return { calls, deps };
}

test("the audio and judge limits stop the run cleanly and the report lists skipped work", async () => {
  const { calls, deps } = fakes();
  // Each two-second recording uses six seconds with its silence, so 0.35 minutes allows three.
  const result = await runProbe("real", [sample("a.wav"), sample("b.wav", false)], ["fast", "slow"], { maxJudgeCalls: 5, maxAudioMinutes: 0.35 }, deps);
  assert.equal(calls.speech, 3);
  assert.equal(calls.judge, 5);
  assert.equal(result.skipped.length, conditions.length * 2 - 3 + judgeCases.length * 2 - 5);
  const report = renderReport(result, "2026-12-14");
  assert.match(report, /b\.wav \(auto, none noise\): audio limit reached/u);
  assert.match(report, /judge limit reached/u);
  assert.match(report, /\| fast \| 3 \| 400\.0 \| 400\.0 \| 700\.0 \| 700\.0 \|/u);
  assert.match(report, /why \\\| is that/u);
});

test("zero limits make no provider call, and one failure does not stop the rest", async () => {
  const none = fakes();
  await runProbe("real", [sample("a.wav")], ["fast"], { maxJudgeCalls: 0, maxAudioMinutes: 0 }, none.deps);
  assert.deepEqual([none.calls.speech, none.calls.judge], [0, 0]);
  const { deps } = fakes();
  let first = true;
  const result = await runProbe("synthetic", [sample("a.wav")], [], { maxJudgeCalls: 0, maxAudioMinutes: 5 }, {
    ...deps, async speech(pcm, language) { if (first) { first = false; throw new Error("closed | early"); } return deps.speech(pcm, language); },
  });
  assert.equal(result.speech.length, conditions.length);
  const report = renderReport(result, "2026-12-14");
  assert.match(report, /Failed: closed \\\| early/u);
  assert.match(report, /computer-generated voices, not students/u);
});

test("the output script is detected for all three scripts", () => {
  assert.deepEqual(outputScripts("hash table"), ["latin"]);
  assert.deepEqual(outputScripts("مجھے نہیں پتا"), ["arabic"]);
  assert.deepEqual(outputScripts("मुझे tombstone नहीं पता"), ["latin", "devanagari"]);
  assert.deepEqual(outputScripts("…"), []);
});

test("added noise has the requested level", () => {
  const noisy = addNoise(Buffer.alloc(64_000), 0.012);
  let energy = 0;
  for (let offset = 0; offset < noisy.length; offset += 2) energy += (noisy.readInt16LE(offset) / 32_768) ** 2;
  assert.ok(Math.abs(Math.sqrt(energy / (noisy.length / 2)) - 0.012) < 0.0005);
});

test("limits and the samples list are checked before any call", () => {
  assert.equal(parseLimit(undefined, 24), 24);
  for (const value of ["-1", "many", ""]) assert.throws(() => parseLimit(value, 24));
  assert.throws(() => readManifest('{"source":"real","samples":[{"file":"../a.wav","language":"urdu","finished":true}]}'));
  assert.equal(readManifest('{"source":"real","samples":[{"file":"a.wav","language":"urdu","finished":false,"pauseAtSec":2}]}').samples.length, 1);
});
