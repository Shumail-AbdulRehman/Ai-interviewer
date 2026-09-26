-- CreateTable
CREATE TABLE "InterviewSocketTicket" (
    "id" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InterviewSocketTicket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InterviewSocketTicket_tokenHash_key" ON "InterviewSocketTicket"("tokenHash");

-- CreateIndex
CREATE INDEX "InterviewSocketTicket_attemptId_expiresAt_idx" ON "InterviewSocketTicket"("attemptId", "expiresAt");

-- AddForeignKey
ALTER TABLE "InterviewSocketTicket" ADD CONSTRAINT "InterviewSocketTicket_attemptId_fkey"
FOREIGN KEY ("attemptId") REFERENCES "AssignmentInterviewAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
