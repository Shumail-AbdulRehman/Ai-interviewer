import test from "node:test";
import assert from "node:assert/strict";
import { deriveParticipantStatus, remainingGrantAttempts } from "../src/services/participantPolicy.service.js";
const now = new Date("2026-09-24T12:00:00Z");
const before = new Date(now.getTime() - 60_000), after = new Date(now.getTime() + 60_000);
const assignment = { opensAt: before, dueAt: after, status: "PUBLISHED" as const };
const original = { type: "ORIGINAL" as const, opensAt: before, closesAt: after, revokedAt: null, maxAttempts: 1, attempts: [] };
test("approved participant starts without a solution", () => assert.equal(deriveParticipantStatus({ assignment, grants: [original] }, now), "INTERVIEW_AVAILABLE"));
test("starting exactly at the due time is rejected", () => assert.equal(deriveParticipantStatus({ assignment, grants: [original] }, after), "MISSED"));
test("retake grants a student-specific deadline exception", () => assert.equal(deriveParticipantStatus({ assignment: { ...assignment, dueAt: before }, grants: [{ ...original, type: "RETAKE" }], attempts: [{ status: "COMPLETED" }] }, now), "RETAKE_AVAILABLE"));
test("used retake cannot advertise another attempt", () => assert.equal(deriveParticipantStatus({ assignment, grants: [{ ...original, type: "RETAKE", attempts: [{ status: "COMPLETED", slotConsumedAt: before }] }], attempts: [{ status: "COMPLETED" }] }, now), "COMPLETED"));
test("active and closing interviews survive the assignment deadline", () => { for (const status of ["IN_PROGRESS", "COMPLETING"] as const) assert.equal(deriveParticipantStatus({ assignment: { ...assignment, dueAt: before }, attempts: [{ status }] }, now), "IN_PROGRESS"); });
test("expired reservations release availability while consumed abandoned slots do not", () => {
  assert.equal(remainingGrantAttempts({ ...original, attempts: [{ status: "CREATED", reservationExpiresAt: before }] }, now), 1);
  assert.equal(remainingGrantAttempts({ ...original, attempts: [{ status: "ABANDONED", slotConsumedAt: before }] }, now), 0);
});
test("closed assignments and revoked grants deny new attempts", () => {
  assert.equal(deriveParticipantStatus({ assignment: { ...assignment, status: "CLOSED" }, grants: [original] }, now), "MISSED");
  assert.equal(deriveParticipantStatus({ assignment, grants: [{ ...original, revokedAt: before }] }, now), "MISSED");
});
