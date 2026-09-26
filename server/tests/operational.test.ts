import assert from "node:assert/strict";
import { test } from "node:test";
import { createWebSocketAdmission, createWindowLimiter } from "../src/middlewares/operational.middleware.js";

test("per-user rate windows reset after their configured interval", () => {
  let now = 0;
  const limiter = createWindowLimiter(() => now);
  const rule = { name: "tickets", limit: 2, windowMs: 1000 };
  assert.equal(limiter.check("student-1", rule).allowed, true);
  assert.equal(limiter.check("student-1", rule).allowed, true);
  const denied = limiter.check("student-1", rule);
  assert.equal(denied.allowed, false);
  assert.equal(denied.retryAfterSeconds, 1);
  assert.equal(limiter.check("student-2", rule).allowed, true);
  now = 1000;
  assert.equal(limiter.check("student-1", rule).allowed, true);
});

test("WebSocket admission enforces per-IP concurrency and release once", () => {
  const gate = createWebSocketAdmission({ maxConnectionsPerIp: 1, maxConnectionsTotal: 2, startsPerMinute: 2 });
  const first = gate.admit("127.0.0.1"); assert.equal(first.allowed, true);
  assert.equal(gate.admit("127.0.0.1").allowed, false);
  const second = gate.admit("127.0.0.2"); assert.equal(second.allowed, true);
  assert.equal(gate.counts().total, 2);
  first.release(); first.release();
  assert.equal(gate.counts().total, 1);
  assert.equal(gate.admit("127.0.0.1").allowed, false); // third start in this minute
  second.release();
  assert.equal(gate.counts().total, 0);
});

test("WebSocket start limit resets after one minute", () => {
  let now = 0;
  const gate = createWebSocketAdmission({ maxConnectionsPerIp: 10, startsPerMinute: 1, clock: () => now });
  const first = gate.admit("127.0.0.1"); first.release();
  assert.equal(gate.admit("127.0.0.1").code, 429);
  now = 60_000;
  const later = gate.admit("127.0.0.1");
  assert.equal(later.allowed, true); later.release();
});
