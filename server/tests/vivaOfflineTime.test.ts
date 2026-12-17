import assert from "node:assert/strict";
import { test } from "node:test";
import { interviewTimes, offlineAllowance, offlineMs, readDisconnections, runningMs } from "../src/viva/live/offlineTime.js";

const sec = (from: number, to: number) => ({ from: from * 1_000, to: to * 1_000 });
const left = (...drops: ReturnType<typeof sec>[]) => {
  const { returnsLeft, returnWithinMs } = offlineAllowance(drops);
  return [returnsLeft, returnWithinMs / 1_000];
};

test("five minutes are shared by all disconnections, and only longer ones use a return", () => {
  assert.deepEqual(left(), [3, 300]);
  assert.deepEqual(left(sec(0, 29)), [3, 271]);
  assert.deepEqual(left(sec(0, 30)), [2, 270]);
  assert.deepEqual(left(sec(0, 60), sec(100, 190)), [1, 150]);
});

test("after the third return only a short drop is left, and never more than the total", () => {
  assert.deepEqual(left(sec(0, 60), sec(100, 160), sec(200, 260)), [0, 30]);
  assert.deepEqual(left(sec(0, 100), sec(200, 300), sec(400, 490)), [0, 10]);
  assert.deepEqual(left(sec(0, 300)), [2, 0]);
  assert.deepEqual(left(sec(0, 400)), [2, 0]);
});

test("the interview clock leaves out only what was offline before a moment", () => {
  const drops = [sec(100, 160), sec(300, 400)];
  const running = (at: number) => runningMs(0, drops, at * 1_000) / 1_000;
  assert.deepEqual([50, 100, 130, 160, 200, 300, 350, 450].map(running), [50, 100, 100, 100, 140, 240, 240, 290]);
  assert.equal(runningMs(5_000, [], 1_000), 0);
  assert.equal(offlineMs(drops), 160_000);
});

test("unreadable or old values count as no disconnections", () => {
  for (const stored of [undefined, null, {}, "x", [{ from: 2, to: 1 }], [{ from: "a" }]]) assert.deepEqual(readDisconnections(stored), []);
  assert.deepEqual(readDisconnections([{ from: 1, to: 2 }]), [{ from: 1, to: 2 }]);
});

test("the length of an interview leaves out offline time, also the last one nobody came back from", () => {
  const at = (seconds: number) => new Date(seconds * 1_000);
  const finished = { startedAt: at(1_000), endedAt: at(1_600), disconnections: [], disconnectedAt: null };
  assert.deepEqual(interviewTimes(finished), { durationSec: 600, disconnections: { count: 0, offlineSec: 0 } });
  assert.deepEqual(interviewTimes({ ...finished, disconnections: [sec(1_100, 1_340)] }),
    { durationSec: 360, disconnections: { count: 1, offlineSec: 240 } });
  assert.deepEqual(interviewTimes({ ...finished, disconnections: [sec(1_100, 1_160)], disconnectedAt: at(1_400) }),
    { durationSec: 340, disconnections: { count: 2, offlineSec: 260 } });
  assert.equal(interviewTimes({ ...finished, endedAt: null }).durationSec, null);
});
