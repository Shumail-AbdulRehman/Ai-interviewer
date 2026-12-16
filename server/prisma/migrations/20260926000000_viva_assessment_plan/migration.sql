-- Phase A: introduce the oral-assessment context without deleting legacy data.
-- Deploy with API/worker stopped after draining active sessions. This guard prevents
-- changing policy while a student is speaking. Do not bypass it by deleting attempts.


CREATE SCHEMA IF NOT EXISTS viva_archive;
REVOKE ALL ON SCHEMA viva_archive FROM PUBLIC;
CREATE TABLE viva_archive."LegacyRecord" (
  "kind" text NOT NULL,
  "id" text NOT NULL,
  "payload" jsonb NOT NULL,
  "archivedAt" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("kind", "id")
);
REVOKE ALL ON TABLE viva_archive."LegacyRecord" FROM PUBLIC;

INSERT INTO viva_archive."LegacyRecord" ("kind", "id", "payload")
SELECT 'Assignment', "id", to_jsonb(a) FROM "Assignment" a;

ALTER TABLE "Assignment" ADD COLUMN "assessmentPlan" jsonb NOT NULL DEFAULT '{"objectives":[]}';
ALTER TABLE "Assignment" ADD COLUMN "planVersion" integer NOT NULL DEFAULT 1;
ALTER TABLE "Assignment" ADD COLUMN "planReviewedAt" timestamp(3);
ALTER TABLE "Assignment" ADD COLUMN "planReviewedRevision" integer;
ALTER TABLE "InterviewEvaluation" ADD COLUMN "planVersion" integer NOT NULL DEFAULT 1;
UPDATE "InterviewEvaluation" SET "planVersion" = "rubricVersion";

-- Preserve real legacy objective content, never invent new knowledge to meet counts.
-- Strict runtime validation blocks invalid converted plans. Teachers must review
-- drafts; incompatible published assignments stay historical and need a new draft.
UPDATE "Assignment" a SET "assessmentPlan" = jsonb_build_object('objectives', (
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', o->>'id', 'title', o->>'label', 'description', o->>'description',
    'expectedKnowledge', COALESCE(o->'requiredEvidence', '[]'::jsonb)
  )), '[]'::jsonb)
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(a."blueprint"->'learningObjectives') = 'array'
    THEN a."blueprint"->'learningObjectives' ELSE '[]'::jsonb END) o
)), "planVersion" = "blueprintVersion";

