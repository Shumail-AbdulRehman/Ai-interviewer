BEGIN;

CREATE TYPE "AssignmentPrepareStatus" AS ENUM ('PREPARING', 'READY', 'FAILED');
CREATE TYPE "AssignmentPrepareStep" AS ENUM ('READ_PDF', 'BUILD_GUIDE', 'MAKE_AUDIO', 'SCHEDULE', 'PUBLISH', 'DONE');
CREATE TYPE "EvaluationScoreStatus" AS ENUM ('SCORED', 'INCOMPLETE');

ALTER TABLE "Assignment"
  ADD COLUMN "minDurationMinutes" INTEGER,
  ADD COLUMN "prepareStatus" "AssignmentPrepareStatus",
  ADD COLUMN "prepareStep" "AssignmentPrepareStep",
  ADD COLUMN "prepareAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "prepareError" JSONB,
  ADD COLUMN "interviewFrom" DATE,
  ADD COLUMN "interviewTo" DATE,
  ADD COLUMN "dailyStartMinute" INTEGER,
  ADD COLUMN "dailyEndMinute" INTEGER,
  ADD COLUMN "timezone" TEXT,
  ADD COLUMN "topicGuide" JSONB,
  ADD COLUMN "guideVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "guideModel" TEXT,
  ADD COLUMN "guidePromptVersion" TEXT;

ALTER TABLE "InterviewAccessGrant" ADD COLUMN "slotStartsAt" TIMESTAMP(3);
CREATE INDEX "InterviewAccessGrant_slotStartsAt_idx" ON "InterviewAccessGrant" ("slotStartsAt");

CREATE TABLE "PreparedAudio" (
  "id" TEXT NOT NULL,
  "assignmentId" TEXT,
  "key" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "textHash" TEXT NOT NULL,
  "voiceId" TEXT NOT NULL,
  "modelId" TEXT NOT NULL,
  "format" TEXT NOT NULL DEFAULT 'mp3_44100_64',
  "storagePublicId" TEXT NOT NULL,
  "bytes" INTEGER NOT NULL,
  "durationMs" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PreparedAudio_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "PreparedAudio" ADD CONSTRAINT "PreparedAudio_assignmentId_fkey"
  FOREIGN KEY ("assignmentId") REFERENCES "Assignment" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE UNIQUE INDEX "PreparedAudio_assignmentId_key_textHash_voiceId_key"
  ON "PreparedAudio" ("assignmentId", "key", "textHash", "voiceId");
-- The compound index permits null assignment IDs, so global phrases need their own unique index.
CREATE UNIQUE INDEX "PreparedAudio_global_key_textHash_voiceId_key"
  ON "PreparedAudio" ("key", "textHash", "voiceId") WHERE "assignmentId" IS NULL;

ALTER TABLE "AssignmentInterviewMessage"
  ADD COLUMN "topicId" TEXT,
  ADD COLUMN "move" TEXT,
  ADD COLUMN "liveVerdict" TEXT,
  ADD COLUMN "timing" JSONB;
CREATE INDEX "AssignmentInterviewMessage_attemptId_topicId_idx"
  ON "AssignmentInterviewMessage" ("attemptId", "topicId");

ALTER TABLE "InterviewEvaluation"
  ADD COLUMN "aiScore" DECIMAL(3,1),
  ADD COLUMN "teacherScore" DECIMAL(3,1),
  ADD COLUMN "teacherScoreReason" VARCHAR(500),
  ADD COLUMN "teacherScoredAt" TIMESTAMP(3),
  ADD COLUMN "teacherScoredById" UUID,
  ADD COLUMN "needsReview" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "reviewReasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "reviewResolvedAt" TIMESTAMP(3),
  ADD COLUMN "reviewResolvedById" UUID,
  ADD COLUMN "scoreStatus" "EvaluationScoreStatus";

COMMIT;
