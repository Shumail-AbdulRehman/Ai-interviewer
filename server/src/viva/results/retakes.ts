import { z } from "zod";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { remainingGrantAttempts } from "../../services/participantPolicy.service.js";

const MAX_RETAKE_WINDOW_MS = 60 * 24 * 60 * 60 * 1000;

export const retakesBodySchema = z.strictObject({
  participantIds: z.array(z.string().trim().min(1)).min(1).max(200),
  closesAt: z.iso.datetime({ offset: true }),
  note: z.string().max(500).optional(),
});

type RetakesBody = z.infer<typeof retakesBodySchema>;
type RetakesInput = RetakesBody & { assignmentId: string; userId: string };

export type RetakesResponse = {
  granted: { participantId: string; closesAt: string }[];
  skipped: { participantId: string; reason: "in_interview" | "not_in_assignment" }[];
};

export class InvalidRetakeDeadlineError extends Error {
  constructor() {
    super("The retake deadline must be in the future and at most 60 days away.");
  }
}

type RetakesDeps = {
  db: Pick<PrismaClient, "$transaction">;
  now(): Date;
  authorizeAssignment(tx: Prisma.TransactionClient, input: { assignmentId: string; userId: string }): Promise<string>;
};

export function createGiveRetakes({ db, now, authorizeAssignment }: RetakesDeps) {
  return async ({ assignmentId, userId, participantIds, closesAt, note }: RetakesInput): Promise<RetakesResponse> => {
    const ids = [...new Set(participantIds)];
    const deadline = new Date(closesAt);
    for (let retries = 0; ; retries++) {
      try {
        return await db.$transaction(async tx => {
          const classroomId = await authorizeAssignment(tx, { assignmentId, userId });
          const opensAt = now();
          const windowMs = deadline.getTime() - opensAt.getTime();
          if (!Number.isFinite(windowMs) || windowMs <= 0 || windowMs > MAX_RETAKE_WINDOW_MS) {
            throw new InvalidRetakeDeadlineError();
          }
          const closingTime = deadline.toISOString();
          const participants = await tx.assignmentParticipant.findMany({
            where: { assignmentId, id: { in: ids } },
            select: {
              id: true,
              studentId: true,
              grants: {
                where: { type: "RETAKE", revokedAt: null, closesAt: { gt: opensAt } },
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                select: {
                  id: true, type: true, maxAttempts: true, opensAt: true, closesAt: true, revokedAt: true,
                  attempts: { select: { status: true, reservationExpiresAt: true, slotConsumedAt: true, slotRefundedAt: true } },
                },
              },
            },
          });
          const liveAttempts = participants.length ? await tx.assignmentInterviewAttempt.findMany({
            where: {
              participant: { studentId: { in: participants.map(row => row.studentId) } },
              OR: [
                { status: { in: ["IN_PROGRESS", "COMPLETING"] } },
                { status: "CREATED", reservationExpiresAt: { gt: opensAt } },
              ],
            },
            select: { participant: { select: { studentId: true } } },
          }) : [];
          const busyStudents = new Set(liveAttempts.map(row => row.participant.studentId));
          const byId = new Map(participants.map(row => [row.id, row]));
          const granted: RetakesResponse["granted"] = [];
          const skipped: RetakesResponse["skipped"] = [];
          const renewedIds: string[] = [];
          const newGrants: Prisma.InterviewAccessGrantCreateManyInput[] = [];
          for (const participantId of ids) {
            const participant = byId.get(participantId);
            if (!participant) {
              skipped.push({ participantId, reason: "not_in_assignment" });
              continue;
            }
            if (busyStudents.has(participant.studentId)) {
              skipped.push({ participantId, reason: "in_interview" });
              continue;
            }
            const unused = participant.grants.find(grant => remainingGrantAttempts(grant, opensAt) > 0);
            if (unused) renewedIds.push(unused.id);
            else newGrants.push({
              participantId, type: "RETAKE", maxAttempts: 1, opensAt, closesAt: deadline,
              slotStartsAt: null, createdById: userId, reason: note ?? null,
            });
            granted.push({ participantId, closesAt: closingTime });
          }

          if (renewedIds.length) {
            await tx.interviewAccessGrant.updateMany({
              where: { id: { in: renewedIds } },
              data: { closesAt: deadline, ...(note !== undefined && { reason: note }) },
            });
            // A future retake issued by the legacy slot API becomes available immediately.
            await tx.interviewAccessGrant.updateMany({
              where: { id: { in: renewedIds }, opensAt: { gt: opensAt } },
              data: { opensAt },
            });
          }
          if (newGrants.length) await tx.interviewAccessGrant.createMany({ data: newGrants });
          await tx.auditLog.create({
            data: {
              classroomId, actorId: userId, action: "VIVA_RETAKES_GRANTED",
              targetType: "ASSIGNMENT", targetId: assignmentId,
              metadata: { grantedCount: granted.length, skippedCount: skipped.length, closesAt: closingTime },
            },
          });
          return { granted, skipped };
        }, { isolationLevel: "Serializable", timeout: 10_000 });
      } catch (error) {
        const conflict = typeof error === "object" && error !== null && "code" in error && error.code === "P2034";
        if (!conflict || retries >= 2) throw error;
      }
    }
  };
}
