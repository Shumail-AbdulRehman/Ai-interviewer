-- Additive only: code that does not know this table keeps working.
CREATE TABLE "InterviewRecording" (
  "id" TEXT NOT NULL,
  "attemptId" TEXT NOT NULL,
  "speaker" "MessageRole" NOT NULL,
  "messageSequence" INTEGER,
  "startMs" INTEGER NOT NULL,
  "durationMs" INTEGER NOT NULL,
  "bytes" INTEGER NOT NULL,
  "mimeType" TEXT NOT NULL,
  "storagePublicId" TEXT NOT NULL,
  "uploadedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "InterviewRecording_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "InterviewRecording_storagePublicId_key" ON "InterviewRecording"("storagePublicId");
CREATE INDEX "InterviewRecording_attemptId_startMs_idx" ON "InterviewRecording"("attemptId", "startMs");
CREATE INDEX "InterviewRecording_createdAt_idx" ON "InterviewRecording"("createdAt");
ALTER TABLE "InterviewRecording" ADD CONSTRAINT "InterviewRecording_attemptId_fkey"
  FOREIGN KEY ("attemptId") REFERENCES "AssignmentInterviewAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
