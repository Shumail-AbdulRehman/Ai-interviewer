import type { PrismaClient } from "../generated/prisma/client.js";
import { InterviewAttemptStatus } from "../generated/prisma/enums.js";
import { abandonedAttemptWhere, completeAttempt } from "../viva/jobs/completeAttempt.js";
import { FINALIZATION_GRACE_MS } from "./interviewPolicy.service.js";

/** Settle a student's expired attempts when the periodic worker is unavailable. */
export async function settleExpiredStudentAttempts(
  db: Pick<PrismaClient, "assignmentInterviewAttempt" | "$transaction">,
  studentId: string,
  now: Date,
) {
  const finalizationCutoff = new Date(now.getTime() - FINALIZATION_GRACE_MS);
  const scope = { participant: { studentId } };
  const legacyScope = { participant: { studentId, assignment: { prepareStatus: null } } };
  const reservations = await db.assignmentInterviewAttempt.updateMany({
    where: { ...scope, status: InterviewAttemptStatus.CREATED, reservationExpiresAt: { lte: now } },
    data: { status: InterviewAttemptStatus.EXPIRED, endedAt: now, failureCode: "RESERVATION_EXPIRED" },
  });
  const finish = completeAttempt({ db, now: () => now });
  const attempts = await db.assignmentInterviewAttempt.findMany({
    where: abandonedAttemptWhere(now, studentId),
    select: { id: true },
  });
  for (const { id } of attempts) {
    await finish({ attemptId: id, reason: "abandoned" });
  }

  const timedOut = await db.assignmentInterviewAttempt.updateMany({
    where: { ...legacyScope, status: InterviewAttemptStatus.IN_PROGRESS, finishBy: { lte: finalizationCutoff } },
    data: { status: InterviewAttemptStatus.ABANDONED, endedAt: now, activeSocketId: null, socketLeaseExpiresAt: null, socketEpoch: { increment: 1 }, failureCode: "TIME_LIMIT_EXCEEDED" },
  });
  const resumeExpired = await db.assignmentInterviewAttempt.updateMany({
    where: {
      ...legacyScope, status: InterviewAttemptStatus.IN_PROGRESS, resumeUntil: { lte: now },
      OR: [{ activeSocketId: null }, { socketLeaseExpiresAt: null }, { socketLeaseExpiresAt: { lte: now } }],
    },
    data: { status: InterviewAttemptStatus.ABANDONED, endedAt: now, activeSocketId: null, socketLeaseExpiresAt: null, socketEpoch: { increment: 1 }, failureCode: "RESUME_WINDOW_EXPIRED" },
  });
  return { reservations: reservations.count, timedOut: timedOut.count, resumeExpired: resumeExpired.count };
}
