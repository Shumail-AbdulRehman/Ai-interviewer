import assert from "node:assert/strict";
import { test } from "node:test";
import { createConnectionWatch } from "../src/lib/connectionWatch.ts";

function setup() {
  let time = 0;
  let tick: (() => void) | undefined;
  const pings: number[] = [];
  let lost = 0;
  const watch = createConnectionWatch({
    ping: id => pings.push(id), onLost: () => { lost++; }, now: () => time,
    every(callback) { tick = callback; return () => { tick = undefined; }; },
  });
  return { watch, pings, lost: () => lost, pass(seconds: number) { time += seconds * 1_000; tick?.(); } };
}

test("a connection that answers is never lost", () => {
  const h = setup();
  h.watch.start();
  for (let turn = 0; turn < 20; turn++) { h.watch.heard(); h.pass(5); }
  assert.equal(h.lost(), 0);
  assert.equal(h.pings.length, 21);
  assert.equal(new Set(h.pings).size, 21);
});

test("silence is noticed after 15 seconds and counted from the first ping without an answer", () => {
  const h = setup();
  h.watch.start();
  h.watch.heard();
  h.pass(5);
  h.pass(5);
  h.pass(5);
  assert.equal(h.lost(), 0);
  h.pass(5);
  assert.equal(h.lost(), 1);
  assert.equal(h.watch.lostSince(), 5_000);
});

test("a background tab whose timer runs a minute late does not lose a working connection", () => {
  const h = setup();
  h.watch.start();
  h.watch.heard();
  h.pass(60);
  h.watch.heard();
  h.pass(60);
  assert.equal(h.lost(), 0);
});

test("before it starts and after it stops nothing is sent, and the loss counts from now", () => {
  const h = setup();
  h.pass(40);
  assert.deepEqual(h.pings, []);
  assert.equal(h.watch.lostSince(), 40_000);
  h.watch.start();
  h.watch.stop();
  h.pass(40);
  assert.equal(h.pings.length, 1);
  assert.equal(h.watch.lostSince(), 80_000);
  assert.equal(h.lost(), 0);
});
