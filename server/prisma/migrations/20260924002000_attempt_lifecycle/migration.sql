ALTER TYPE "InterviewAttemptStatus" ADD VALUE IF NOT EXISTS 'COMPLETING';
ALTER TYPE "AttemptMessageKind" ADD VALUE IF NOT EXISTS 'ANSWER';
CREATE TYPE "InterviewTicketPurpose" AS ENUM ('START', 'RESUME');

ALTER TABLE "AssignmentInterviewAttempt"
  ADD COLUMN "reservationExpiresAt" TIMESTAMP(3),
  ADD COLUMN "slotConsumedAt" TIMESTAMP(3),
  ADD COLUMN "slotRefundedAt" TIMESTAMP(3),
  ADD COLUMN "slotRefundReason" TEXT,
  ADD COLUMN "assignmentSnapshot" JSONB,
  ADD COLUMN "submissionSnapshot" JSONB,
  ADD COLUMN "progress" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN "nextMessageSequence" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "sessionPhase" TEXT NOT NULL DEFAULT 'RESERVED',
  ADD COLUMN "pendingAssistantSequence" INTEGER,
  ADD COLUMN "lastPlaybackAckSequence" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "pendingTurnId" TEXT,
  ADD COLUMN "socketLeaseExpiresAt" TIMESTAMP(3),
  ADD COLUMN "socketEpoch" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "resumeUntil" TIMESTAMP(3),
  ADD COLUMN "finishBy" TIMESTAMP(3);

ALTER TABLE "InterviewSocketTicket"
  ADD COLUMN "userId" UUID,
  ADD COLUMN "purpose" "InterviewTicketPurpose" NOT NULL DEFAULT 'START',
  ADD COLUMN "expectedEpoch" INTEGER NOT NULL DEFAULT 0;
UPDATE "InterviewSocketTicket" AS ticket
SET "userId" = participant."studentId"
FROM "AssignmentInterviewAttempt" AS attempt
JOIN "AssignmentParticipant" AS participant ON participant."id" = attempt."participantId"
WHERE ticket."attemptId" = attempt."id";
DELETE FROM "InterviewSocketTicket" WHERE "userId" IS NULL;
ALTER TABLE "InterviewSocketTicket" ALTER COLUMN "userId" SET NOT NULL;
UPDATE "InterviewSocketTicket" SET "expiresAt" = LEAST("expiresAt", NOW());

ALTER TABLE "AssignmentInterviewMessage"
  ADD COLUMN "turnId" TEXT,
  ADD COLUMN "objectiveId" TEXT,
  ADD COLUMN "audioPlayedAt" TIMESTAMP(3);

ALTER TABLE "InterviewEvaluation"
  ADD COLUMN "generation" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "processingLeaseUntil" TIMESTAMP(3),
  ADD COLUMN "retryCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "failureCode" TEXT;

CREATE TABLE "EvaluationOutbox" (
  "id" TEXT NOT NULL,
  "attemptId" TEXT NOT NULL,
  "generation" INTEGER NOT NULL,
  "eventType" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "dispatchedAt" TIMESTAMP(3),
  "retryAt" TIMESTAMP(3),
  "retryCount" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "EvaluationOutbox_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "EvaluationOutbox" ADD CONSTRAINT "EvaluationOutbox_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "AssignmentInterviewAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE UNIQUE INDEX "EvaluationOutbox_attemptId_generation_eventType_key" ON "EvaluationOutbox"("attemptId", "generation", "eventType");
CREATE INDEX "EvaluationOutbox_dispatchedAt_retryAt_idx" ON "EvaluationOutbox"("dispatchedAt", "retryAt");
CREATE INDEX "AssignmentInterviewAttempt_reservationExpiresAt_status_idx" ON "AssignmentInterviewAttempt"("reservationExpiresAt", "status");
CREATE INDEX "AssignmentInterviewAttempt_socketLeaseExpiresAt_status_idx" ON "AssignmentInterviewAttempt"("socketLeaseExpiresAt", "status");
CREATE UNIQUE INDEX "AssignmentInterviewMessage_attemptId_turnId_role_key" ON "AssignmentInterviewMessage"("attemptId", "turnId", "role");
