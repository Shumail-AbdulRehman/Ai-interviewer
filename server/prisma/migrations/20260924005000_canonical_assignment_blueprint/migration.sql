-- One-time normalization of the legacy generated rubric into the versioned blueprint.
-- Historical blueprint.learningObjectives may disagree with rubric IDs/labels. The
-- legacy rubric is authoritative for assessment, so both canonical objectives and
-- criteria are derived from it. Existing question tracks are retained.
-- Draft reviews are invalidated for teacher inspection of the explicit criteria.
UPDATE "Assignment" AS assignment
SET "blueprint" = jsonb_build_object(
      'schemaVersion', 1,
      'learningObjectives', (
        SELECT jsonb_agg(jsonb_build_object(
          'id', criterion.value->>'id',
          'label', criterion.value->>'label',
          'description', criterion.value->>'description',
          'weight', (criterion.value->>'weight')::integer,
          'required', true,
          'requiredEvidence', jsonb_build_array(left(criterion.value->>'description', 300))
        ) ORDER BY criterion.ordinality)
        FROM jsonb_array_elements(assignment."rubric") WITH ORDINALITY AS criterion(value, ordinality)
      ),
      'rubric', (
        SELECT jsonb_agg(jsonb_build_object(
          'objectiveId', criterion.value->>'id',
          'demonstrated', left('Clearly explains ' || (criterion.value->>'description'), 1200),
          'partial', left('Partly explains ' || (criterion.value->>'description'), 1200),
          'insufficientEvidence', left('No answer establishes ' || (criterion.value->>'description'), 1200)
        ) ORDER BY criterion.ordinality)
        FROM jsonb_array_elements(assignment."rubric") WITH ORDINALITY AS criterion(value, ordinality)
      ),
      'questionTracks', assignment."blueprint"->'questionTracks'
    ),
    "rubricReviewedAt" = CASE WHEN assignment."status" = 'DRAFT' THEN NULL ELSE assignment."rubricReviewedAt" END,
    "rubricReviewedRevision" = CASE WHEN assignment."status" = 'DRAFT' THEN NULL ELSE assignment."rubricReviewedRevision" END
WHERE assignment."blueprint"->>'schemaVersion' IS NULL
  AND jsonb_typeof(assignment."blueprint"->'questionTracks') = 'array'
  AND jsonb_typeof(assignment."rubric") = 'array'
  AND jsonb_array_length(assignment."rubric") BETWEEN 1 AND 10
  AND jsonb_array_length(assignment."blueprint"->'questionTracks') BETWEEN 1 AND 5
  AND NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(assignment."rubric") AS criterion(value)
    WHERE length(trim(COALESCE(criterion.value->>'id', ''))) NOT BETWEEN 1 AND 80
       OR length(trim(COALESCE(criterion.value->>'label', ''))) NOT BETWEEN 1 AND 200
       OR length(trim(COALESCE(criterion.value->>'description', ''))) NOT BETWEEN 1 AND 2000
       OR CASE WHEN COALESCE(criterion.value->>'weight', '') ~ '^[1-9][0-9]*$' THEN (criterion.value->>'weight')::numeric NOT BETWEEN 1 AND 10 ELSE true END
       OR (SELECT count(*) FROM jsonb_array_elements(assignment."rubric") AS other(value) WHERE other.value->>'id' = criterion.value->>'id') <> 1
  )
  AND NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(assignment."blueprint"->'questionTracks') AS track(value)
    WHERE track.value #>> '{}' NOT IN ('implementation', 'debugging', 'edge-case', 'testing', 'tradeoff')
       OR (SELECT count(*) FROM jsonb_array_elements(assignment."blueprint"->'questionTracks') AS other(value) WHERE other.value = track.value) <> 1
  );

UPDATE "Assignment"
SET "blueprint" = '{"schemaVersion":1,"learningObjectives":[],"rubric":[],"questionTracks":[]}'::jsonb
WHERE "status" = 'DRAFT' AND "blueprint" = '{}'::jsonb AND "rubric" = '[]'::jsonb;

ALTER TABLE "Assignment" ALTER COLUMN "blueprint" SET DEFAULT '{"schemaVersion":1,"learningObjectives":[],"rubric":[],"questionTracks":[]}'::jsonb;
