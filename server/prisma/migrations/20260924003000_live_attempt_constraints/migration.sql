DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "AssignmentInterviewAttempt"
    WHERE "status" IN ('CREATED', 'IN_PROGRESS', 'COMPLETING')
    GROUP BY "participantId"
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate live attempts exist; run the reviewed repair script before applying this migration.';
  END IF;
END $$;
CREATE UNIQUE INDEX "AssignmentInterviewAttempt_one_live_per_participant"
  ON "AssignmentInterviewAttempt" ("participantId")
  WHERE "status" IN ('CREATED', 'IN_PROGRESS', 'COMPLETING');
