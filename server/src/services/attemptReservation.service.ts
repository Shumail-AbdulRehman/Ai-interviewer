import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "../generated/prisma/client.js";
import { finalizationDeadline } from "./interviewPolicy.service.js";
import { AssignmentStatus, InterviewAttemptStatus, InterviewTicketPurpose } from "../generated/prisma/enums.js";
import { settleExpiredStudentAttempts } from "./studentAttemptRecovery.service.js";
import { studentInterviewAccess, studentInterviewSelect, studentInterviewWhere } from "../viva/student/studentInterviews.js";

export class AttemptPolicyError extends Error {
  constructor(public code: string, message: string, public httpStatus = 409) { super(message); }
}

const liveStatuses = [InterviewAttemptStatus.CREATED, InterviewAttemptStatus.IN_PROGRESS, InterviewAttemptStatus.COMPLETING];
const ticketHash = (value: string) => createHash("sha256").update(value).digest("hex");
const fiveMinutes = 5 * 60_000;

type ReservationDb = Pick<PrismaClient, "assignmentInterviewAttempt" | "$transaction">;

export function createAttemptReservation({ db, settleExpired = settleExpiredStudentAttempts }: {
  db: ReservationDb;
  settleExpired?: typeof settleExpiredStudentAttempts;
}) {
  return (assignmentId: string, studentId: string, now: Date) => reserve(db, settleExpired, assignmentId, studentId, now);
}

async function reserve(db: ReservationDb, settleExpired: typeof settleExpiredStudentAttempts, assignmentId: string, studentId: string, now: Date) {
  await settleExpired(db, studentId, now);
  for (let retry = 0; retry < 3; retry += 1) {
    try {
      return await db.$transaction(async tx => {
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${studentId}::uuid FOR UPDATE`;
        const participant = await tx.assignmentParticipant.findFirst({
          where: { ...studentInterviewWhere(studentId), assignmentId },
          select: {
            ...studentInterviewSelect,
            id: true,
            assignment: { select: { ...studentInterviewSelect.assignment.select, assessmentPlan: true } },
            attempts: { orderBy: { attemptNumber: "desc" }, take: 1, select: { attemptNumber: true } },
          },
        });
        if (!participant) throw new AttemptPolicyError("NOT_FOUND", "Assignment not found.", 404);
        const access = studentInterviewAccess(participant, now);
        const existing = await tx.assignmentInterviewAttempt.findFirst({ where: { participantId: participant.id, status: { in: liveStatuses } }, orderBy: { createdAt: "desc" } });
        if (existing?.status === InterviewAttemptStatus.CREATED && (!existing.reservationExpiresAt || existing.reservationExpiresAt <= now)) {
          await tx.assignmentInterviewAttempt.updateMany({ where: { id: existing.id, status: InterviewAttemptStatus.CREATED }, data: { status: InterviewAttemptStatus.EXPIRED, endedAt: now } });
        } else if (existing) {
          if (access?.grant.id !== existing.grantId) throw new AttemptPolicyError("SLOT_CHANGED", "Your interview window changed. Refresh and try again.");
          if ((existing.status === InterviewAttemptStatus.IN_PROGRESS || existing.status === InterviewAttemptStatus.COMPLETING) && (!existing.resumeUntil || existing.resumeUntil <= now || !existing.finishBy || finalizationDeadline(existing.finishBy) <= now)) throw new AttemptPolicyError("RESUME_EXPIRED", "This interview can no longer be resumed.");
          if (existing.status === InterviewAttemptStatus.IN_PROGRESS && (!existing.finishBy || existing.finishBy <= now)) throw new AttemptPolicyError("RESUME_EXPIRED", "This interview can no longer be resumed.");
          if (existing.status === InterviewAttemptStatus.COMPLETING) return { attemptId: existing.id, status: existing.status, resume: true, ticket: null, expiresInSeconds: 0 };
          const token = randomBytes(32).toString("base64url");
          const purpose = existing.status === InterviewAttemptStatus.CREATED ? InterviewTicketPurpose.START : InterviewTicketPurpose.RESUME;
          let expiresAt = new Date(now.getTime() + 60_000);
          if (purpose === InterviewTicketPurpose.START) {
            const start = requireStartAccess(participant.assignment.status, access);
            expiresAt = new Date(Math.min(expiresAt.getTime(), start.closesAt.getTime(), existing.reservationExpiresAt!.getTime()));
          }
          await tx.interviewSocketTicket.create({ data: { attemptId: existing.id, userId: studentId, purpose, expectedEpoch: existing.socketEpoch, tokenHash: ticketHash(token), expiresAt } });
          return { attemptId: existing.id, status: existing.status, resume: true, ticket: token, expiresInSeconds: Math.max(1, Math.floor((expiresAt.getTime() - now.getTime()) / 1000)) };
        }
        const otherLive = await tx.assignmentInterviewAttempt.findFirst({ where: { participant: { studentId }, status: { in: liveStatuses } }, select: { id: true } });
        if (otherLive) throw new AttemptPolicyError("OTHER_INTERVIEW_ACTIVE", "Finish your other interview before starting this one.");
        const { grant, closesAt } = requireStartAccess(participant.assignment.status, access);
        const reservationExpiresAt = new Date(Math.min(now.getTime() + fiveMinutes, closesAt.getTime()));
        const attemptNumber = (participant.attempts[0]?.attemptNumber ?? 0) + 1;
        const plan = participant.assignment.assessmentPlan as { objectives?: Array<{ id?: string }> };
        const objectiveOrder = plan.objectives?.map(item => item.id).filter((id): id is string => typeof id === "string") ?? [];
        const attempt = await tx.assignmentInterviewAttempt.create({ data: { participantId: participant.id, grantId: grant.id, attemptNumber, reservationExpiresAt, questionPlan: { version: 2, seed: randomBytes(16).toString("hex"), objectiveOrder } } });
        const token = randomBytes(32).toString("base64url");
        const ticketExpiresAt = new Date(Math.min(now.getTime() + 60_000, reservationExpiresAt.getTime()));
        await tx.interviewSocketTicket.create({ data: { attemptId: attempt.id, userId: studentId, purpose: InterviewTicketPurpose.START, expectedEpoch: 0, tokenHash: ticketHash(token), expiresAt: ticketExpiresAt } });
        return { attemptId: attempt.id, status: attempt.status, resume: false, ticket: token, expiresInSeconds: Math.max(1, Math.floor((ticketExpiresAt.getTime() - now.getTime()) / 1000)) };
      }, { isolationLevel: "Serializable", timeout: 10_000 });
    } catch (error) {
      if ((error as { code?: string }).code === "P2034" && retry < 2) continue;
      throw error;
    }
  }
  throw new AttemptPolicyError("RESERVATION_BUSY", "Could not reserve an interview right now. Please retry.", 503);
}

function requireStartAccess(
  status: AssignmentStatus, access: ReturnType<typeof studentInterviewAccess>,
) {
  if (access?.window === "preparing" || status === AssignmentStatus.DRAFT) {
    throw new AttemptPolicyError("NOT_OPEN_YET", "Your interview window is not open yet.");
  }
  if (access?.window === "closed") throw new AttemptPolicyError("WINDOW_CLOSED", "Your interview window has closed.");
  if (status !== AssignmentStatus.PUBLISHED) throw new AttemptPolicyError("ASSIGNMENT_CLOSED", "This assignment is not open for interviews.");
  if (!access?.available) throw new AttemptPolicyError("INTERVIEW_UNAVAILABLE", "No interview window or attempt is available right now.");
  return access;
}

export async function reserveAssignmentAttempt(assignmentId: string, studentId: string, now = new Date()) {
  const { prisma } = await import("../lib/prisma.js");
  return reserve(prisma, settleExpiredStudentAttempts, assignmentId, studentId, now);
}
