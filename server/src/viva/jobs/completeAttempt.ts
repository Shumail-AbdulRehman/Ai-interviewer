import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { RESUME_WINDOW_MS } from "../../services/interviewPolicy.service.js";
import { VIVA_MARK_EVENT } from "../queues.js";

export type CompletionReason = "completed" | "left" | "time" | "abandoned" | "technical_failure";
/** The attempt's failure code when the student could not come back in time. */
export const CONNECTION_LOST = "CONNECTION_LOST";

export type CompleteAttemptDeps = { db: Pick<PrismaClient, "$transaction">; now(): Date };

export function abandonedAttemptWhere(now: Date, studentId?: string): Prisma.AssignmentInterviewAttemptWhereInput {
  return {
    participant: { ...(studentId === undefined ? {} : { studentId }), assignment: { prepareStatus: "READY" } },
    startedAt: { not: null },
    evaluation: null,
    outboxEvents: { none: {} },
    OR: [
      { status: "ABANDONED" },
      {
        status: "IN_PROGRESS",
        OR: [
          {
            resumeUntil: { lte: now },
            OR: [{ activeSocketId: null }, { socketLeaseExpiresAt: null }, { socketLeaseExpiresAt: { lte: now } }],
          },
          { finishBy: { lte: new Date(now.getTime() - RESUME_WINDOW_MS) } },
        ],
      },
    ],
  };
}

export function completeAttempt({ db, now }: CompleteAttemptDeps) {
  return async ({ attemptId, reason }: { attemptId: string; reason: CompletionReason }): Promise<{ completed: boolean }> => {
    const completedAt = now();
    const status = reason === "technical_failure" ? "TECHNICAL_FAILURE" : "COMPLETED";
    return db.$transaction(async tx => {
      const attempt = await tx.assignmentInterviewAttempt.findUnique({
        where: { id: attemptId },
        select: {
          participantId: true, status: true, endedAt: true,
          resumeUntil: true, disconnectedAt: true, activeSocketId: true, lastActivityAt: true,
        },
      });
      if (!attempt || attempt.status === "COMPLETED" || attempt.status === "TECHNICAL_FAILURE") {
        return { completed: false };
      }

      const recoveringAbandoned = reason === "abandoned" && attempt.status === "ABANDONED";
      const endedAt = recoveringAbandoned ? attempt.endedAt ?? completedAt : completedAt;
      // An unsaved ending has neither a disconnection nor a claim. A claim that is still there means that the server stopped.
      const lostAt = reason === "abandoned" && attempt.status === "IN_PROGRESS" && attempt.resumeUntil && attempt.resumeUntil <= completedAt
        ? attempt.disconnectedAt ?? (attempt.activeSocketId ? attempt.lastActivityAt : null) : null;
      const eligible: Prisma.AssignmentInterviewAttemptWhereInput = reason === "abandoned"
        ? { ...abandonedAttemptWhere(completedAt), status: attempt.status }
        : { status: { in: ["IN_PROGRESS", "COMPLETING"] } };

      const changed = await tx.assignmentInterviewAttempt.updateMany({
        where: { id: attemptId, ...eligible },
        data: {
          status,
          endedAt,
          sessionPhase: status,
          ...(lostAt && { failureCode: CONNECTION_LOST, disconnectedAt: lostAt }),
          activeSocketId: null,
          socketLeaseExpiresAt: null,
          resumeUntil: null,
          pendingAssistantSequence: null,
          pendingTurnId: null,
          socketEpoch: { increment: 1 },
        },
      });
      if (changed.count !== 1) return { completed: false };

      if (recoveringAbandoned) {
        await tx.assignmentParticipant.updateMany({
          where: { id: attempt.participantId, OR: [{ completedAt: null }, { completedAt: { lt: endedAt } }] },
          data: { status: "COMPLETED", completedAt: endedAt },
        });
      } else {
        await tx.assignmentParticipant.update({
          where: { id: attempt.participantId },
          data: { status: "COMPLETED", completedAt: endedAt },
        });
      }
      await tx.assignmentParticipant.updateMany({
        where: { id: attempt.participantId, primaryAttemptId: null },
        data: { primaryAttemptId: attemptId },
      });

      const { generation } = await tx.interviewEvaluation.upsert({
        where: { attemptId },
        create: { attemptId, generation: 1, status: "QUEUED" },
        update: {
          generation: { increment: 1 },
          status: "QUEUED",
          retryCount: 0,
          processingLeaseUntil: null,
          failureCode: null,
          failureReason: null,
          evaluatedAt: null,
        },
        select: { generation: true },
      });
      await tx.evaluationOutbox.create({ data: { attemptId, generation, eventType: VIVA_MARK_EVENT } });
      return { completed: true };
    });
  };
}
