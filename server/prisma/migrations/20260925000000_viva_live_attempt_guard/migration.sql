-- Keep the already-applied viva migration files unchanged. On databases still
-- awaiting that upgrade, this migration runs first and rejects live sessions.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "AssignmentInterviewAttempt"
    WHERE "status" IN ('CREATED', 'IN_PROGRESS', 'COMPLETING')
  ) THEN
    RAISE EXCEPTION 'Drain/cancel reserved and finish active interviews before applying viva migrations.';
  END IF;
END $$;
