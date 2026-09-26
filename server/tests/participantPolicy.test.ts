import test from "node:test";
import assert from "node:assert/strict";
import { deriveParticipantStatus } from "../src/services/participantPolicy.service.js";
import { AssignmentParticipantStatus as Status, AssignmentStatus, InterviewAttemptStatus, SubmissionStatus } from "../src/generated/prisma/enums.js";

const now = new Date("2026-09-24T12:00:00Z");
const assignment = {
  opensAt: new Date("2026-09-01T00:00:00Z"),
  dueAt: new Date("2026-09-20T00:00:00Z"),
  status: AssignmentStatus.PUBLISHED,
};

test("retake remains available after the original deadline with a locked solution", () => {
  assert.equal(deriveParticipantStatus({
    assignment,
    submission: { status: SubmissionStatus.LOCKED },
    grants: [{ type: "RETAKE", opensAt: new Date("2026-09-24T11:00:00Z"), closesAt: new Date("2026-09-24T13:00:00Z"), revokedAt: null }],
    attempts: [{ status: InterviewAttemptStatus.COMPLETED }],
  }, now), Status.RETAKE_AVAILABLE);
});

test("an expired unused retake does not erase a completed attempt", () => {
  assert.equal(deriveParticipantStatus({
    assignment,
    submission: { status: SubmissionStatus.LOCKED },
    grants: [{ type: "RETAKE", opensAt: new Date("2026-09-21T00:00:00Z"), closesAt: new Date("2026-09-22T00:00:00Z"), revokedAt: null }],
    attempts: [{ status: InterviewAttemptStatus.COMPLETED }],
  }, now), Status.COMPLETED);
});

test("an unfinished attempt remains in progress after original due time", () => {
  assert.equal(deriveParticipantStatus({
    assignment,
    submission: { status: SubmissionStatus.LOCKED },
    attempts: [{ status: InterviewAttemptStatus.IN_PROGRESS }],
  }, now), Status.IN_PROGRESS);
});

test("a closing interview remains in progress while evaluation is being queued", () => {
  assert.equal(deriveParticipantStatus({
    assignment,
    submission: { status: SubmissionStatus.LOCKED },
    attempts: [{ status: InterviewAttemptStatus.COMPLETING }],
  }, now), Status.IN_PROGRESS);
});
