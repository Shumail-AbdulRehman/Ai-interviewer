import { createHash, randomBytes } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { AssignmentStatus, ClassroomRole, InterviewAccessGrantType, InterviewAttemptStatus, InterviewTicketPurpose, MembershipStatus, SubmissionStatus } from "../generated/prisma/enums.js";

export class AttemptPolicyError extends Error {
  constructor(public code: string, message: string, public httpStatus = 409) { super(message); }
}

const liveStatuses = [InterviewAttemptStatus.CREATED, InterviewAttemptStatus.IN_PROGRESS, InterviewAttemptStatus.COMPLETING];
const ticketHash = (value: string) => createHash("sha256").update(value).digest("hex");
const fiveMinutes = 5 * 60_000;

export async function reserveAssignmentAttempt(assignmentId: string, studentId: string, now = new Date()) {
  for (let retry = 0; retry < 3; retry += 1) {
    try {
      return await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${studentId}::uuid FOR UPDATE`;
        const participant = await tx.assignmentParticipant.findFirst({
          where: { assignmentId, studentId, assignment: { classroom: { memberships: { some: { userId: studentId, role: ClassroomRole.STUDENT, status: MembershipStatus.ACTIVE } } } } },
          include: { assignment: true, submission: { include: { assets: { where: { deletedAt: null }, select: { id: true } } } }, grants: { include: { attempts: { select: { status: true, reservationExpiresAt: true, slotConsumedAt: true, slotRefundedAt: true } } } }, attempts: { orderBy: { attemptNumber: "desc" }, take: 1 } },
        });
        if (!participant) throw new AttemptPolicyError("NOT_FOUND", "Assignment not found.", 404);
        const existing = await tx.assignmentInterviewAttempt.findFirst({ where: { participantId: participant.id, status: { in: liveStatuses } }, orderBy: { createdAt: "desc" } });
        if (existing?.status === InterviewAttemptStatus.CREATED && existing.reservationExpiresAt && existing.reservationExpiresAt <= now) {
          await tx.assignmentInterviewAttempt.updateMany({ where: { id: existing.id, status: InterviewAttemptStatus.CREATED }, data: { status: InterviewAttemptStatus.EXPIRED, endedAt: now } });
        } else if (existing) {
          if ((existing.status === InterviewAttemptStatus.IN_PROGRESS || existing.status === InterviewAttemptStatus.COMPLETING) && (!existing.resumeUntil || existing.resumeUntil <= now)) throw new AttemptPolicyError("RESUME_EXPIRED", "This interview can no longer be resumed.");
          if (existing.status === InterviewAttemptStatus.IN_PROGRESS && (!existing.finishBy || existing.finishBy <= now)) throw new AttemptPolicyError("RESUME_EXPIRED", "This interview can no longer be resumed.");
          if (existing.status === InterviewAttemptStatus.COMPLETING) return { attemptId: existing.id, status: existing.status, resume: true, ticket: null, expiresInSeconds: 0 };
          const token = randomBytes(32).toString("base64url");
          const purpose = existing.status === InterviewAttemptStatus.CREATED ? InterviewTicketPurpose.START : InterviewTicketPurpose.RESUME;
          await tx.interviewSocketTicket.create({ data: { attemptId: existing.id, userId: studentId, purpose, expectedEpoch: existing.socketEpoch, tokenHash: ticketHash(token), expiresAt: new Date(now.getTime() + 60_000) } });
          return { attemptId: existing.id, status: existing.status, resume: true, ticket: token, expiresInSeconds: 60 };
        }
        const otherLive = await tx.assignmentInterviewAttempt.findFirst({ where: { participant: { studentId }, status: { in: liveStatuses } }, select: { id: true } });
        if (otherLive) throw new AttemptPolicyError("OTHER_INTERVIEW_ACTIVE", "Finish your other interview before starting this one.");
        if (participant.assignment.status !== AssignmentStatus.PUBLISHED) throw new AttemptPolicyError("ASSIGNMENT_CLOSED", "This assignment is not open for interviews.");
        const submission = participant.submission;
        if (!submission?.assets.length) throw new AttemptPolicyError("SUBMISSION_REQUIRED", "Upload and submit your solution before starting.");
        const eligible = participant.grants.filter(grant => !grant.revokedAt && grant.opensAt <= now && grant.closesAt > now).sort((a, b) => (a.type === InterviewAccessGrantType.RETAKE ? -1 : 0) - (b.type === InterviewAccessGrantType.RETAKE ? -1 : 0));
        const grant = eligible.find(item => {
          if (item.type === InterviewAccessGrantType.ORIGINAL && submission.status !== SubmissionStatus.SUBMITTED) return false;
          if (item.type === InterviewAccessGrantType.RETAKE && submission.status !== SubmissionStatus.LOCKED) return false;
          const used = item.attempts.filter(attempt => Boolean(attempt.slotConsumedAt && !attempt.slotRefundedAt) || (attempt.status === InterviewAttemptStatus.CREATED && Boolean(attempt.reservationExpiresAt && attempt.reservationExpiresAt > now))).length;
          return used < item.maxAttempts;
        });
        if (!grant) throw new AttemptPolicyError("INTERVIEW_UNAVAILABLE", "No interview window or attempt is available right now.");
        const reservationExpiresAt = new Date(Math.min(now.getTime() + fiveMinutes, grant.closesAt.getTime()));
        const attemptNumber = (participant.attempts[0]?.attemptNumber ?? 0) + 1;
        const blueprint = participant.assignment.blueprint as { learningObjectives?: Array<{ id?: string }> };
        const objectiveOrder = Array.isArray(blueprint.learningObjectives) ? blueprint.learningObjectives.map(item => item.id).filter((id): id is string => typeof id === "string").slice(0, 20) : [];
        const attempt = await tx.assignmentInterviewAttempt.create({ data: { participantId: participant.id, grantId: grant.id, attemptNumber, submissionVersion: submission.version, reservationExpiresAt, questionPlan: { version: 1, seed: randomBytes(16).toString("hex"), objectiveOrder, questionModes: ["implementation", "debugging", "edge-case"] } } });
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
