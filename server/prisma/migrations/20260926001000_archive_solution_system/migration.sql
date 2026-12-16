-- Phase C: application consumers have been removed. Preserve historical records in
-- an inaccessible-to-app archive before removing the obsolete active schema.
BEGIN;
INSERT INTO viva_archive."LegacyRecord" ("kind", "id", "payload")
SELECT 'AssignmentSubmission', "id", to_jsonb(s) FROM "AssignmentSubmission" s;
INSERT INTO viva_archive."LegacyRecord" ("kind", "id", "payload")
SELECT 'SubmissionAsset', "id", to_jsonb(s) FROM "StoredAsset" s
WHERE "submissionId" IS NOT NULL OR "ownerType" = 'SUBMISSION';
INSERT INTO viva_archive."LegacyRecord" ("kind", "id", "payload")
SELECT 'SubmissionAssetOperation', "id", to_jsonb(s) FROM "AssetOperation" s WHERE "ownerType" = 'SUBMISSION';
INSERT INTO viva_archive."LegacyRecord" ("kind", "id", "payload")
SELECT 'AttemptSubmissionContext', "id", jsonb_build_object('submissionVersion', "submissionVersion", 'submissionSnapshot', "submissionSnapshot")
FROM "AssignmentInterviewAttempt";
INSERT INTO viva_archive."LegacyRecord" ("kind", "id", "payload")
SELECT 'ParticipantSubmissionPolicy', "id", jsonb_build_object('submissionRequired', "submissionRequired", 'status', "status")
FROM "AssignmentParticipant";

-- Do not delete remote files. Archived metadata retains their identifiers/hashes.
-- Remove queued legacy operations so the worker cannot erase retained files.
DELETE FROM "AssetOperation" WHERE "ownerType" = 'SUBMISSION';
DELETE FROM "StoredAsset" WHERE "submissionId" IS NOT NULL OR "ownerType" = 'SUBMISSION';
ALTER TABLE "StoredAsset" DROP COLUMN "submissionId";
DROP TABLE "AssignmentSubmission";
DROP TYPE "SubmissionStatus";
ALTER TABLE "AssignmentParticipant" DROP COLUMN "submissionRequired";
ALTER TABLE "AssignmentInterviewAttempt" DROP COLUMN "submissionVersion", DROP COLUMN "submissionSnapshot";
ALTER TABLE "Assignment" DROP COLUMN "rubric", DROP COLUMN "blueprint", DROP COLUMN "blueprintVersion",
  DROP COLUMN "rubricReviewedAt", DROP COLUMN "rubricReviewedRevision";
ALTER TABLE "InterviewEvaluation" DROP COLUMN "rubricVersion";

ALTER TABLE "AssignmentParticipant" ALTER COLUMN "status" DROP DEFAULT;
UPDATE "AssignmentParticipant" SET "status" = 'INTERVIEW_AVAILABLE' WHERE "status" = 'SUBMISSION_REQUIRED';
ALTER TYPE "AssignmentParticipantStatus" RENAME TO "AssignmentParticipantStatus_old";
CREATE TYPE "AssignmentParticipantStatus" AS ENUM ('UPCOMING','READY','INTERVIEW_AVAILABLE','IN_PROGRESS','COMPLETED','MISSED','RETAKE_AVAILABLE');
ALTER TABLE "AssignmentParticipant" ALTER COLUMN "status" TYPE "AssignmentParticipantStatus" USING "status"::text::"AssignmentParticipantStatus";
ALTER TABLE "AssignmentParticipant" ALTER COLUMN "status" SET DEFAULT 'INTERVIEW_AVAILABLE';
DROP TYPE "AssignmentParticipantStatus_old";

ALTER TYPE "AssetOwnerType" RENAME TO "AssetOwnerType_old";
CREATE TYPE "AssetOwnerType" AS ENUM ('ASSIGNMENT');
ALTER TABLE "StoredAsset" ALTER COLUMN "ownerType" TYPE "AssetOwnerType" USING "ownerType"::text::"AssetOwnerType";
ALTER TABLE "AssetOperation" ALTER COLUMN "ownerType" TYPE "AssetOwnerType" USING "ownerType"::text::"AssetOwnerType";
DROP TYPE "AssetOwnerType_old";
COMMIT;
