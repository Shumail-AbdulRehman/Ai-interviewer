import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type { SetScoreBody } from "../contracts/dto.js";
import { VIVA_MARK_EVENT } from "../queues.js";
import type { RecordingAccess } from "../recording/recordingAccess.js";
import { createGiveRetakes } from "./retakes.js";
import { buildStudentReport } from "./studentReport.js";

const ownerSelect = { classroom: { select: { id: true, ownerId: true } } } as const;
const reportSelect = {
  id: true,
  attemptNumber: true,
  status: true,
  startedAt: true,
  endedAt: true,
  disconnections: true,
  disconnectedAt: true,
  failureCode: true,
  assignmentSnapshot: true,
  participant: {
    select: {
      id: true,
      assignmentId: true,
      student: { select: { fullName: true, email: true } },
      attempts: {
        select: {
          id: true, attemptNumber: true, status: true, startedAt: true, endedAt: true,
          evaluation: { select: { status: true, aiScore: true, teacherScore: true } },
        },
      },
    },
  },
  messages: {
    orderBy: { sequence: "asc" },
    select: { sequence: true, role: true, kind: true, content: true, displayContent: true, topicId: true, move: true, createdAt: true },
  },
  evaluation: {
    select: {
      status: true, aiScore: true, teacherScore: true, teacherScoreReason: true, scoreStatus: true,
      needsReview: true, reviewResolvedAt: true, reviewReasons: true, result: true,
    },
  },
} as const satisfies Prisma.AssignmentInterviewAttemptSelect;

type ErrorCode = "FORBIDDEN" | "NOT_FOUND" | "NO_EVALUATION" | "NOT_FAILED";
export class AttemptReportError extends Error {
  constructor(public readonly code: ErrorCode, message: string) {
    super(message);
  }
}

export type AttemptReportDeps = {
  db: Pick<PrismaClient, "assignmentInterviewAttempt" | "interviewEvaluation" | "$transaction">;
  canTeach(classroomId: string, userId: string): Promise<boolean>;
  recordings: RecordingAccess;
  now(): Date;
};

type AttemptAction = { attemptId: string; userId: string };
type ClassroomOwner = { id: string; ownerId: string };

export function createAttemptReportService({ db, canTeach, recordings, now }: AttemptReportDeps) {
  async function requireOwner(classroom: ClassroomOwner, userId: string) {
    if (classroom.ownerId !== userId || !await canTeach(classroom.id, userId)) {
      throw new AttemptReportError("FORBIDDEN", "Classroom owner access required.");
    }
    return classroom.id;
  }

  async function authorizeAttempt({ attemptId, userId }: AttemptAction) {
    const attempt = await db.assignmentInterviewAttempt.findUnique({
      where: { id: attemptId },
      select: { participant: { select: { assignment: { select: ownerSelect } } } },
    });
    if (!attempt) throw new AttemptReportError("NOT_FOUND", "Interview attempt not found.");
    return requireOwner(attempt.participant.assignment.classroom, userId);
  }

  return {
    async getReport(input: AttemptAction) {
      await authorizeAttempt(input);
      const row = await db.assignmentInterviewAttempt.findUnique({ where: { id: input.attemptId }, select: reportSelect });
      if (!row) throw new AttemptReportError("NOT_FOUND", "Interview attempt not found.");
      return buildStudentReport(row);
    },

    async getRecording(input: AttemptAction) {
      await authorizeAttempt(input);
      return recordings.list(input.attemptId);
    },

    async getRecordingPiece(input: AttemptAction & { pieceId: string }) {
      await authorizeAttempt(input);
      const piece = await recordings.audio(input.attemptId, input.pieceId);
      if (!piece) throw new AttemptReportError("NOT_FOUND", "This recording is not available.");
      return piece;
    },

    async setScore(input: AttemptAction & SetScoreBody) {
      const { attemptId, userId, score, reason } = input;
      const classroomId = await authorizeAttempt(input);
      await db.$transaction(async tx => {
        const changed = await tx.interviewEvaluation.updateMany({
          where: { attemptId },
          data: { teacherScore: score, teacherScoreReason: reason, teacherScoredAt: now(), teacherScoredById: userId },
        });
        if (changed.count === 0) throw new AttemptReportError("NO_EVALUATION", "No evaluation is available for this attempt.");
        await tx.auditLog.create({
          data: {
            classroomId, actorId: userId, action: "VIVA_SCORE_OVERRIDDEN",
            targetType: "ASSIGNMENT_INTERVIEW_ATTEMPT", targetId: attemptId,
            metadata: { score, reason },
          },
        });
      });
    },

    async resolveReview(input: AttemptAction) {
      await authorizeAttempt(input);
      await db.interviewEvaluation.updateMany({
        where: { attemptId: input.attemptId, needsReview: true, reviewResolvedAt: null },
        data: { reviewResolvedAt: now(), reviewResolvedById: input.userId },
      });
    },

    giveRetakes: createGiveRetakes({
      db,
      now,
      async authorizeAssignment(tx, { assignmentId, userId }) {
        const assignment = await tx.assignment.findUnique({ where: { id: assignmentId }, select: ownerSelect });
        if (!assignment) throw new AttemptReportError("NOT_FOUND", "Assignment not found.");
        return requireOwner(assignment.classroom, userId);
      },
    }),

    async retryMarking(input: AttemptAction) {
      const { attemptId } = input;
      await authorizeAttempt(input);
      await db.$transaction(async tx => {
        const evaluation = await tx.interviewEvaluation.findUnique({
          where: { attemptId }, select: { status: true, generation: true },
        });
        const notFailed = new AttemptReportError("NOT_FAILED", "Only failed marking can be retried.");
        if (evaluation?.status !== "FAILED") throw notFailed;
        const generation = evaluation.generation + 1;
        const changed = await tx.interviewEvaluation.updateMany({
          where: { attemptId, generation: evaluation.generation, status: "FAILED" },
          data: {
            generation, status: "QUEUED", retryCount: 0, processingLeaseUntil: null,
            failureCode: null, failureReason: null, evaluatedAt: null,
          },
        });
        if (changed.count !== 1) throw notFailed;
        await tx.evaluationOutbox.create({ data: { attemptId, generation, eventType: VIVA_MARK_EVENT } });
      });
    },
  };
}

export type AttemptReportService = ReturnType<typeof createAttemptReportService>;
