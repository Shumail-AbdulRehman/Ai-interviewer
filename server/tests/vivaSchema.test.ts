import assert from "node:assert/strict";
import { test } from "node:test";
import type { Prisma } from "../src/generated/prisma/client.js";
import {
  AssignmentPrepareStatus,
  AssignmentPrepareStep,
  EvaluationScoreStatus,
} from "../src/generated/prisma/enums.js";

test("assignment preparation has exactly the three lifecycle statuses", () => {
  assert.deepEqual(AssignmentPrepareStatus, {
    PREPARING: "PREPARING",
    READY: "READY",
    FAILED: "FAILED",
  });
});

test("assignment preparation has exactly the six persisted steps", () => {
  assert.deepEqual(AssignmentPrepareStep, {
    READ_PDF: "READ_PDF",
    BUILD_GUIDE: "BUILD_GUIDE",
    MAKE_AUDIO: "MAKE_AUDIO",
    SCHEDULE: "SCHEDULE",
    PUBLISH: "PUBLISH",
    DONE: "DONE",
  });
});

test("evaluations distinguish scored and incomplete results", () => {
  assert.deepEqual(EvaluationScoreStatus, {
    SCORED: "SCORED",
    INCOMPLETE: "INCOMPLETE",
  });
});

// Check the generated write types with tsc because tsx only transpiles.
void ({
  assignment: {
    minDurationMinutes: 5,
    maxDurationMinutes: 10,
    prepareStatus: AssignmentPrepareStatus.FAILED,
    prepareStep: AssignmentPrepareStep.BUILD_GUIDE,
    prepareAttempts: 3,
    prepareError: { code: "GUIDE_INVALID", message: "The guide could not be prepared." },
    interviewFrom: new Date("2026-12-14"),
    interviewTo: new Date("2026-12-15"),
    dailyStartMinute: 540,
    dailyEndMinute: 600,
    timezone: "Asia/Karachi",
    topicGuide: { topics: [] },
    guideVersion: 1,
    guideModel: "guide-model",
    guidePromptVersion: "v1",
    preparedAudio: { connect: { id: "prepared-audio" } },
  },
  grant: {
    slotStartsAt: new Date("2026-12-14T04:00:00Z"),
  },
  preparedAudio: {
    id: "prepared-audio",
    assignmentId: null,
    key: "greeting",
    text: "Assalam-o-alaikum.",
    textHash: "greeting-hash",
    voiceId: "voice",
    modelId: "eleven_flash_v2_5",
    format: "mp3_44100_64",
    storagePublicId: "viva-audio/greeting",
    bytes: 4000,
    durationMs: 500,
    createdAt: new Date("2026-12-10T12:00:00Z"),
  },
  message: {
    topicId: "hash-tables",
    move: "target_gap",
    liveVerdict: "partly",
    timing: { speechEndAt: 100, committedAt: 150, speculative: true },
  },
  evaluation: {
    aiScore: 7.5,
    teacherScore: 8,
    teacherScoreReason: "Reviewed the explanation.",
    teacherScoredAt: new Date("2026-12-14T05:00:00Z"),
    teacherScoredById: "71cadabb-1cb1-4b7a-916d-65dc4d349244",
    needsReview: true,
    reviewReasons: ["Checked evidence"],
    reviewResolvedAt: new Date("2026-12-14T05:00:00Z"),
    reviewResolvedById: "71cadabb-1cb1-4b7a-916d-65dc4d349244",
    scoreStatus: EvaluationScoreStatus.SCORED,
    result: { schemaVersion: 4 },
  },
} satisfies {
  assignment: Partial<Prisma.AssignmentCreateInput>;
  grant: Partial<Prisma.InterviewAccessGrantCreateInput>;
  preparedAudio: Prisma.PreparedAudioUncheckedCreateInput;
  message: Partial<Prisma.AssignmentInterviewMessageCreateInput>;
  evaluation: Partial<Prisma.InterviewEvaluationCreateInput>;
});
