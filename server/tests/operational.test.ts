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

test("a class of 60 on one network connects together, and again while the old connections are still open", () => {
  const gate = createWebSocketAdmission();
  const places = Array.from({ length: 120 }, () => gate.admit());
  assert.ok(places.every(place => place !== null));
});

test("the whole server has a limit, and a closed connection frees its place once", () => {
  const gate = createWebSocketAdmission({ maxConnections: 2 });
  const first = gate.admit();
  assert.ok(first && gate.admit());
  assert.equal(gate.admit(), null);
  first();
  first();
  assert.ok(gate.admit());
  assert.equal(gate.admit(), null);
});
