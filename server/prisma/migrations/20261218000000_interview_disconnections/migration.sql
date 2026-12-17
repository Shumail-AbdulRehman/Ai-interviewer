-- Additive: the running version ignores both columns.
ALTER TABLE "AssignmentInterviewAttempt"
  ADD COLUMN "disconnections" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "disconnectedAt" TIMESTAMP(3);
