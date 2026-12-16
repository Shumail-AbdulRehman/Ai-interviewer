ALTER TABLE "Assignment" ADD COLUMN "planCacheHash" text;
ALTER TABLE "Assignment" ADD COLUMN "planPromptVersion" text;
ALTER TABLE "Assignment" ADD COLUMN "planModel" text;
ALTER TABLE "AssignmentInterviewMessage" ADD COLUMN "conceptId" text;
ALTER TABLE "AssignmentInterviewMessage" ADD COLUMN "questionTemplateId" text;
ALTER TABLE "AssignmentInterviewMessage" ADD COLUMN "questionSource" text;
CREATE INDEX "AssignmentInterviewMessage_attemptId_conceptId_idx"
  ON "AssignmentInterviewMessage" ("attemptId", "conceptId");
