import assert from "node:assert/strict";
import { test } from "node:test";
import { openWindowGrantRows } from "../src/viva/schedule/openWindowGrants.js";

const publishedAt = new Date("2026-12-12T08:00:00Z");
const deadline = new Date("2026-12-20T14:30:00Z");

test("original grants have one attempt, open at publication or enrollment and close at the exact deadline", () => {
  const assignedAt = new Date("2026-12-13T10:00:00Z");
  assert.deepEqual(openWindowGrantRows([
    { id: "original", assignedAt: new Date("2026-12-01"), grants: [] },
    { id: "late", assignedAt, grants: [{ type: "RETAKE" }] },
  ], publishedAt, deadline), [
    { participantId: "original", type: "ORIGINAL", opensAt: publishedAt, closesAt: deadline, slotStartsAt: null, maxAttempts: 1 },
    { participantId: "late", type: "ORIGINAL", opensAt: assignedAt, closesAt: deadline, slotStartsAt: null, maxAttempts: 1 },
  ]);
});

test("existing originals and participants without time left receive no additional grants", () => {
  assert.deepEqual(openWindowGrantRows([
    { id: "already-granted", assignedAt: publishedAt, grants: [{ type: "ORIGINAL" }] },
    { id: "deadline", assignedAt: deadline, grants: [] },
    { id: "after-deadline", assignedAt: new Date("2026-12-21"), grants: [] },
  ], publishedAt, deadline), []);
});
