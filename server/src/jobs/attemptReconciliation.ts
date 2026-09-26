import { prisma } from "../lib/prisma.js";
import { AttemptMessageKind, InterviewAttemptStatus, MessageRole } from "../generated/prisma/enums.js";
import { completeAssignmentAttempt } from "../services/evaluationOutbox.service.js";

export type AttemptRecoveryCounts = { expiredReservations: number; clearedSocketLeases: number; abandoned: number; completed: number; technicalFailures: number };
const FINALIZATION_MS = 30_000;

/** Bounded, conditional sweeps; safe to run from multiple worker instances. */
export async function reconcileAttemptLifecycle(limit = 25, now = new Date()): Promise<AttemptRecoveryCounts> {
  const counts: AttemptRecoveryCounts = { expiredReservations: 0, clearedSocketLeases: 0, abandoned: 0, completed: 0, technicalFailures: 0 };
  const reservations = await prisma.assignmentInterviewAttempt.findMany({ where: { status: InterviewAttemptStatus.CREATED, reservationExpiresAt: { lte: now } }, select: { id: true }, take: limit, orderBy: { reservationExpiresAt: "asc" } });
  for (const row of reservations) {
    const changed = await prisma.assignmentInterviewAttempt.updateMany({ where: { id: row.id, status: InterviewAttemptStatus.CREATED, reservationExpiresAt: { lte: now } }, data: { status: InterviewAttemptStatus.EXPIRED, endedAt: now, activeSocketId: null, socketLeaseExpiresAt: null, failureCode: "RESERVATION_EXPIRED" } });
    counts.expiredReservations += changed.count;
  }
  const staleSockets = await prisma.assignmentInterviewAttempt.findMany({ where: { status: { in: [InterviewAttemptStatus.IN_PROGRESS, InterviewAttemptStatus.COMPLETING] }, activeSocketId: { not: null }, socketLeaseExpiresAt: { lte: now } }, select: { id: true, socketEpoch: true, activeSocketId: true }, take: limit, orderBy: { socketLeaseExpiresAt: "asc" } });
  for (const row of staleSockets) {
    const changed = await prisma.assignmentInterviewAttempt.updateMany({ where: { id: row.id, socketEpoch: row.socketEpoch, activeSocketId: row.activeSocketId, socketLeaseExpiresAt: { lte: now }, status: { in: [InterviewAttemptStatus.IN_PROGRESS, InterviewAttemptStatus.COMPLETING] } }, data: { activeSocketId: null, socketLeaseExpiresAt: null } });
    counts.clearedSocketLeases += changed.count;
  }
  const finalizationCutoff = new Date(now.getTime() - FINALIZATION_MS);
  const active = await prisma.assignmentInterviewAttempt.findMany({ where: { status: InterviewAttemptStatus.IN_PROGRESS, OR: [{ resumeUntil: { lte: now }, activeSocketId: null }, { finishBy: { lte: finalizationCutoff } }] }, select: { id: true, socketEpoch: true, resumeUntil: true, finishBy: true }, take: limit, orderBy: { updatedAt: "asc" } });
  for (const row of active) {
    const timeLimit = Boolean(row.finishBy && row.finishBy <= finalizationCutoff);
    const changed = await prisma.assignmentInterviewAttempt.updateMany({ where: { id: row.id, socketEpoch: row.socketEpoch, status: InterviewAttemptStatus.IN_PROGRESS, ...(timeLimit ? { finishBy: { lte: finalizationCutoff } } : { resumeUntil: { lte: now }, activeSocketId: null }) }, data: { status: InterviewAttemptStatus.ABANDONED, endedAt: now, activeSocketId: null, socketLeaseExpiresAt: null, socketEpoch: { increment: 1 }, failureCode: timeLimit ? "TIME_LIMIT_EXCEEDED" : "RESUME_WINDOW_EXPIRED" } });
    counts.abandoned += changed.count;
  }
  const completing = await prisma.assignmentInterviewAttempt.findMany({ where: { status: InterviewAttemptStatus.COMPLETING }, select: { id: true, socketEpoch: true, updatedAt: true, resumeUntil: true, activeSocketId: true, messages: { where: { role: MessageRole.ASSISTANT, kind: AttemptMessageKind.CLOSING }, orderBy: { sequence: "desc" }, take: 1, select: { sequence: true, audioPlayedAt: true, createdAt: true } } }, take: limit, orderBy: { updatedAt: "asc" } });
  for (const row of completing) {
    const closing = row.messages[0];
    if (closing?.audioPlayedAt) {
      const result = await completeAssignmentAttempt(row.id, row.socketEpoch, closing.sequence);
      if (result.completed) { counts.completed += 1; continue; }
    }
    const since = closing?.createdAt ?? row.updatedAt;
    if (row.activeSocketId || (row.resumeUntil ? row.resumeUntil > now : since.getTime() + 120_000 > now.getTime())) continue;
    const changed = await prisma.assignmentInterviewAttempt.updateMany({ where: { id: row.id, socketEpoch: row.socketEpoch, status: InterviewAttemptStatus.COMPLETING, activeSocketId: null, ...(row.resumeUntil ? { resumeUntil: { lte: now } } : closing ? { messages: { some: { sequence: closing.sequence, kind: AttemptMessageKind.CLOSING, audioPlayedAt: null, createdAt: { lte: new Date(now.getTime() - 120_000) } } } } : { updatedAt: { lte: new Date(now.getTime() - 120_000) } }) }, data: { status: InterviewAttemptStatus.TECHNICAL_FAILURE, endedAt: now, activeSocketId: null, socketLeaseExpiresAt: null, socketEpoch: { increment: 1 }, slotRefundedAt: now, slotRefundReason: "CLOSING_NOT_ACKNOWLEDGED", failureCode: "CLOSING_NOT_ACKNOWLEDGED" } });
    counts.technicalFailures += changed.count;
  }
  return counts;
}
