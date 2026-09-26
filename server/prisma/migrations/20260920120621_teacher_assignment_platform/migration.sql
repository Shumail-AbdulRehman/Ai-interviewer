-- CreateEnum
CREATE TYPE "ClassroomRole" AS ENUM ('TEACHER', 'STUDENT');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('ACTIVE', 'REMOVED');

-- CreateEnum
CREATE TYPE "JoinRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "AssignmentParticipantStatus" AS ENUM ('UPCOMING', 'READY', 'SUBMISSION_REQUIRED', 'INTERVIEW_AVAILABLE', 'IN_PROGRESS', 'COMPLETED', 'MISSED', 'RETAKE_AVAILABLE');

-- CreateEnum
CREATE TYPE "SubmissionStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'LOCKED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AssetOwnerType" AS ENUM ('ASSIGNMENT', 'SUBMISSION');

-- CreateEnum
CREATE TYPE "InterviewAttemptStatus" AS ENUM ('CREATED', 'IN_PROGRESS', 'COMPLETED', 'ABANDONED', 'EXPIRED', 'TECHNICAL_FAILURE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "InterviewAccessGrantType" AS ENUM ('ORIGINAL', 'RETAKE');

-- CreateEnum
CREATE TYPE "EvaluationStatus" AS ENUM ('QUEUED', 'PROCESSING', 'READY', 'FAILED');

-- CreateEnum
CREATE TYPE "UnderstandingLevel" AS ENUM ('DEMONSTRATED', 'PARTIAL', 'INSUFFICIENT_EVIDENCE');

-- CreateEnum
CREATE TYPE "AttemptMessageKind" AS ENUM ('OPENING', 'QUESTION', 'DEPTH_NUDGE', 'CLOSING');

-- CreateTable
CREATE TABLE "Classroom" (
    "id" TEXT NOT NULL,
    "ownerId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "courseCode" TEXT,
    "description" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Karachi',
    "joinCodeHash" TEXT NOT NULL,
    "joinCodeLast4" TEXT NOT NULL,
    "joinCodeCreatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "joinCodeExpiresAt" TIMESTAMP(3),
    "allowJoinRequests" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Classroom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassroomMembership" (
    "id" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "role" "ClassroomRole" NOT NULL,
    "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClassroomMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassroomJoinRequest" (
    "id" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "studentId" UUID NOT NULL,
    "status" "JoinRequestStatus" NOT NULL DEFAULT 'PENDING',
    "note" VARCHAR(300),
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClassroomJoinRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Assignment" (
    "id" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "instructions" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" "AssignmentStatus" NOT NULL DEFAULT 'DRAFT',
    "opensAt" TIMESTAMP(3) NOT NULL,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "targetDurationMinutes" INTEGER NOT NULL DEFAULT 10,
    "maxDurationMinutes" INTEGER NOT NULL DEFAULT 15,
    "interviewLanguage" TEXT NOT NULL DEFAULT 'URDU_MIXED',
    "rubric" JSONB NOT NULL DEFAULT '[]',
    "blueprint" JSONB NOT NULL DEFAULT '{}',
    "blueprintVersion" INTEGER NOT NULL DEFAULT 1,
    "publishedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Assignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssignmentParticipant" (
    "id" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "studentId" UUID NOT NULL,
    "status" "AssignmentParticipantStatus" NOT NULL DEFAULT 'SUBMISSION_REQUIRED',
    "submissionRequired" BOOLEAN NOT NULL DEFAULT true,
    "primaryAttemptId" TEXT,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "missedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssignmentParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssignmentSubmission" (
    "id" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" "SubmissionStatus" NOT NULL DEFAULT 'DRAFT',
    "repositoryUrl" VARCHAR(2048),
    "submittedAt" TIMESTAMP(3),
    "lockedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssignmentSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoredAsset" (
    "id" TEXT NOT NULL,
    "ownerType" "AssetOwnerType" NOT NULL,
    "assignmentId" TEXT,
    "submissionId" TEXT,
    "cloudinaryPublicId" TEXT NOT NULL,
    "cloudinaryVersion" TEXT,
    "resourceType" TEXT NOT NULL DEFAULT 'raw',
    "deliveryType" TEXT NOT NULL DEFAULT 'private',
    "originalFilename" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "extractedText" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "StoredAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InterviewAccessGrant" (
    "id" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "type" "InterviewAccessGrantType" NOT NULL,
    "opensAt" TIMESTAMP(3) NOT NULL,
    "closesAt" TIMESTAMP(3) NOT NULL,
    "maxAttempts" INTEGER NOT NULL DEFAULT 1,
    "createdById" UUID,
    "reason" VARCHAR(500),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InterviewAccessGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssignmentInterviewAttempt" (
    "id" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "grantId" TEXT NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "submissionVersion" INTEGER NOT NULL,
    "status" "InterviewAttemptStatus" NOT NULL DEFAULT 'CREATED',
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "lastActivityAt" TIMESTAMP(3),
    "questionPlan" JSONB NOT NULL DEFAULT '{}',
    "currentQuestionSequence" INTEGER NOT NULL DEFAULT 0,
    "activeSocketId" TEXT,
    "failureCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssignmentInterviewAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssignmentInterviewMessage" (
    "id" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "role" "MessageRole" NOT NULL,
    "kind" "AttemptMessageKind" NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssignmentInterviewMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InterviewEvaluation" (
    "id" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "status" "EvaluationStatus" NOT NULL DEFAULT 'QUEUED',
    "rubricVersion" INTEGER NOT NULL,
    "model" TEXT,
    "promptVersion" TEXT NOT NULL DEFAULT 'v1',
    "result" JSONB,
    "evaluatedAt" TIMESTAMP(3),
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InterviewEvaluation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "actorId" UUID,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Classroom_joinCodeHash_key" ON "Classroom"("joinCodeHash");

-- CreateIndex
CREATE INDEX "Classroom_ownerId_idx" ON "Classroom"("ownerId");

-- CreateIndex
CREATE INDEX "ClassroomMembership_userId_status_idx" ON "ClassroomMembership"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ClassroomMembership_classroomId_userId_key" ON "ClassroomMembership"("classroomId", "userId");

-- CreateIndex
CREATE INDEX "ClassroomJoinRequest_classroomId_status_idx" ON "ClassroomJoinRequest"("classroomId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ClassroomJoinRequest_classroomId_studentId_key" ON "ClassroomJoinRequest"("classroomId", "studentId");

-- CreateIndex
CREATE INDEX "Assignment_classroomId_status_idx" ON "Assignment"("classroomId", "status");

-- CreateIndex
CREATE INDEX "Assignment_dueAt_idx" ON "Assignment"("dueAt");

-- CreateIndex
CREATE UNIQUE INDEX "AssignmentParticipant_primaryAttemptId_key" ON "AssignmentParticipant"("primaryAttemptId");

-- CreateIndex
CREATE INDEX "AssignmentParticipant_studentId_status_idx" ON "AssignmentParticipant"("studentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AssignmentParticipant_assignmentId_studentId_key" ON "AssignmentParticipant"("assignmentId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "AssignmentSubmission_participantId_key" ON "AssignmentSubmission"("participantId");

-- CreateIndex
CREATE UNIQUE INDEX "StoredAsset_cloudinaryPublicId_key" ON "StoredAsset"("cloudinaryPublicId");

-- CreateIndex
CREATE INDEX "StoredAsset_assignmentId_idx" ON "StoredAsset"("assignmentId");

-- CreateIndex
CREATE INDEX "StoredAsset_submissionId_idx" ON "StoredAsset"("submissionId");

-- CreateIndex
CREATE INDEX "InterviewAccessGrant_participantId_opensAt_closesAt_idx" ON "InterviewAccessGrant"("participantId", "opensAt", "closesAt");

-- CreateIndex
CREATE INDEX "AssignmentInterviewAttempt_participantId_status_idx" ON "AssignmentInterviewAttempt"("participantId", "status");

-- CreateIndex
CREATE INDEX "AssignmentInterviewAttempt_grantId_idx" ON "AssignmentInterviewAttempt"("grantId");

-- CreateIndex
CREATE UNIQUE INDEX "AssignmentInterviewAttempt_participantId_attemptNumber_key" ON "AssignmentInterviewAttempt"("participantId", "attemptNumber");

-- CreateIndex
CREATE INDEX "AssignmentInterviewMessage_attemptId_createdAt_idx" ON "AssignmentInterviewMessage"("attemptId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AssignmentInterviewMessage_attemptId_sequence_key" ON "AssignmentInterviewMessage"("attemptId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "InterviewEvaluation_attemptId_key" ON "InterviewEvaluation"("attemptId");

-- CreateIndex
CREATE INDEX "AuditLog_classroomId_createdAt_idx" ON "AuditLog"("classroomId", "createdAt");

-- AddForeignKey
ALTER TABLE "Classroom" ADD CONSTRAINT "Classroom_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassroomMembership" ADD CONSTRAINT "ClassroomMembership_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassroomMembership" ADD CONSTRAINT "ClassroomMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassroomJoinRequest" ADD CONSTRAINT "ClassroomJoinRequest_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassroomJoinRequest" ADD CONSTRAINT "ClassroomJoinRequest_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassroomJoinRequest" ADD CONSTRAINT "ClassroomJoinRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssignmentParticipant" ADD CONSTRAINT "AssignmentParticipant_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "Assignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssignmentParticipant" ADD CONSTRAINT "AssignmentParticipant_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssignmentParticipant" ADD CONSTRAINT "AssignmentParticipant_primaryAttemptId_fkey" FOREIGN KEY ("primaryAttemptId") REFERENCES "AssignmentInterviewAttempt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssignmentSubmission" ADD CONSTRAINT "AssignmentSubmission_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "AssignmentParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoredAsset" ADD CONSTRAINT "StoredAsset_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "Assignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoredAsset" ADD CONSTRAINT "StoredAsset_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "AssignmentSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewAccessGrant" ADD CONSTRAINT "InterviewAccessGrant_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "AssignmentParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewAccessGrant" ADD CONSTRAINT "InterviewAccessGrant_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssignmentInterviewAttempt" ADD CONSTRAINT "AssignmentInterviewAttempt_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "AssignmentParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssignmentInterviewAttempt" ADD CONSTRAINT "AssignmentInterviewAttempt_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "InterviewAccessGrant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssignmentInterviewMessage" ADD CONSTRAINT "AssignmentInterviewMessage_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "AssignmentInterviewAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewEvaluation" ADD CONSTRAINT "InterviewEvaluation_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "AssignmentInterviewAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
