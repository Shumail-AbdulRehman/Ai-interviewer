import { createHash } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { AssignmentParticipantStatus, AssignmentStatus, AssetOwnerType, InterviewAttemptStatus, InterviewTicketPurpose, SubmissionStatus } from "../generated/prisma/enums.js";
import { AttemptPolicyError } from "./attemptReservation.service.js";
import { config } from "../config/env.js";
import { validateAssignmentBlueprint } from "./assignmentBlueprintPolicy.service.js";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export async function activateAssignmentAttempt(input: { attemptId: string; studentId: string; ticket: string; socketId: string; now?: Date }) {
  const now = input.now ?? new Date();
  for (let retry = 0; retry < 3; retry += 1) {
    try {
      return await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${input.studentId}::uuid FOR UPDATE`;
        const attempt = await tx.assignmentInterviewAttempt.findUnique({ where: { id: input.attemptId }, include: { grant: { include: { attempts: { select: { id: true, slotConsumedAt: true, slotRefundedAt: true } } } }, participant: { include: { assignment: { include: { assets: { where: { ownerType: AssetOwnerType.ASSIGNMENT, deletedAt: null }, orderBy: { createdAt: "desc" }, take: 1 }, classroom: { include: { memberships: { where: { userId: input.studentId, role: "STUDENT", status: "ACTIVE" }, select: { id: true } } } } } }, submission: { include: { assets: { where: { deletedAt: null }, select: { id: true, originalFilename: true, sha256: true, extractedText: true, byteSize: true } } } } } } } });
        if (!attempt || attempt.participant.studentId !== input.studentId || !attempt.participant.assignment.classroom.memberships.length) throw new AttemptPolicyError("NOT_FOUND", "Attempt not found.", 404);
        const ticket = await tx.interviewSocketTicket.findFirst({ where: { attemptId: attempt.id, userId: input.studentId, tokenHash: hash(input.ticket), consumedAt: null, expiresAt: { gt: now } } });
        if (!ticket || ticket.expectedEpoch !== attempt.socketEpoch) throw new AttemptPolicyError("TICKET_INVALID", "Session ticket expired. Request a new one.", 401);
        const claimedTicket = await tx.interviewSocketTicket.updateMany({ where: { id: ticket.id, consumedAt: null }, data: { consumedAt: now } });
        if (claimedTicket.count !== 1) throw new AttemptPolicyError("TICKET_USED", "Session ticket has already been used.", 409);
        if (ticket.purpose === InterviewTicketPurpose.RESUME) {
          if ((attempt.status !== InterviewAttemptStatus.IN_PROGRESS && attempt.status !== InterviewAttemptStatus.COMPLETING) || !attempt.resumeUntil || attempt.resumeUntil <= now || (attempt.status === InterviewAttemptStatus.IN_PROGRESS && (!attempt.finishBy || attempt.finishBy <= now))) throw new AttemptPolicyError("RESUME_EXPIRED", "This interview cannot be resumed.");
          if (attempt.activeSocketId && attempt.socketLeaseExpiresAt && attempt.socketLeaseExpiresAt > now) throw new AttemptPolicyError("SESSION_ALREADY_ACTIVE", "This interview is already open in another tab.");
          const claimed = await tx.assignmentInterviewAttempt.updateMany({ where: { id: attempt.id, status: attempt.status, socketEpoch: attempt.socketEpoch }, data: { socketEpoch: { increment: 1 }, activeSocketId: input.socketId, socketLeaseExpiresAt: new Date(now.getTime() + 30_000), resumeUntil: new Date(attempt.status === InterviewAttemptStatus.COMPLETING ? now.getTime() + 120_000 : Math.min(now.getTime() + 120_000, attempt.finishBy?.getTime() ?? now.getTime() + 120_000)), lastActivityAt: now } });
          if (claimed.count !== 1) throw new AttemptPolicyError("SESSION_CHANGED", "Session changed. Request a new ticket.");
          return { id: attempt.id, epoch: attempt.socketEpoch + 1, status: attempt.status, finishBy: attempt.finishBy, assignmentSnapshot: attempt.assignmentSnapshot, submissionSnapshot: attempt.submissionSnapshot, questionPlan: attempt.questionPlan, progress: attempt.progress, currentQuestionSequence: attempt.currentQuestionSequence, pendingAssistantSequence: attempt.pendingAssistantSequence };
        }
        if (!config.ASSIGNMENT_INTERVIEWS_ENABLED) throw new AttemptPolicyError("INTERVIEWS_UNAVAILABLE", "New interviews are not available yet.", 503);
        if (ticket.purpose !== InterviewTicketPurpose.START || attempt.status !== InterviewAttemptStatus.CREATED || !attempt.reservationExpiresAt || attempt.reservationExpiresAt <= now) throw new AttemptPolicyError("RESERVATION_EXPIRED", "Reservation expired. Return to the assignment.");
        const participant = attempt.participant;
        const assignment = participant.assignment;
        const submission = participant.submission;
        if (assignment.status !== AssignmentStatus.PUBLISHED || !submission || !submission.assets.length || submission.version !== attempt.submissionVersion || attempt.grant.revokedAt || attempt.grant.opensAt > now || attempt.grant.closesAt <= now) throw new AttemptPolicyError("SUBMISSION_CHANGED", "Assignment or solution changed. Return to the assignment.");
        const expectedStatus = attempt.grant.type === "ORIGINAL" ? SubmissionStatus.SUBMITTED : SubmissionStatus.LOCKED;
        if (submission.status !== expectedStatus) throw new AttemptPolicyError("SUBMISSION_CHANGED", "Solution state changed. Return to the assignment.");
        const usedSlots = attempt.grant.attempts.filter(item => item.id !== attempt.id && item.slotConsumedAt && !item.slotRefundedAt).length;
        if (usedSlots >= attempt.grant.maxAttempts) throw new AttemptPolicyError("ATTEMPT_ALREADY_USED", "This interview attempt has already been used.");
        const material = assignment.assets[0];
        let blueprint;
        try { blueprint = validateAssignmentBlueprint(assignment.blueprint); }
        catch { throw new AttemptPolicyError("INTERVIEW_CONTEXT_UNAVAILABLE", "Interview blueprint is incomplete. Ask your teacher for help."); }
        if (!material?.extractedText) throw new AttemptPolicyError("INTERVIEW_CONTEXT_UNAVAILABLE", "Interview material is incomplete. Ask your teacher for help.");
        const solutionContext = submission.assets.map(asset => asset.extractedText?.slice(0, 12_000) || "").filter(Boolean).join("\n\n").slice(0, 30_000);
        if (!solutionContext && !submission.repositoryUrl) throw new AttemptPolicyError("SOLUTION_CONTEXT_UNAVAILABLE", "We could not read your solution files. Ask your teacher for help.");
        const assignmentSnapshot = { version: 1, assignmentId: assignment.id, revision: assignment.version, title: assignment.title, instructions: assignment.instructions, rubric: assignment.rubric, blueprint, language: assignment.interviewLanguage, targetDurationMinutes: assignment.targetDurationMinutes, maxDurationMinutes: assignment.maxDurationMinutes, material: { id: material.id, sha256: material.sha256, text: material.extractedText.slice(0, 30_000) } };
        const submissionSnapshot = { version: 1, submissionId: submission.id, submissionVersion: submission.version, repositoryUrl: submission.repositoryUrl, files: submission.assets.map(asset => ({ id: asset.id, name: asset.originalFilename, sha256: asset.sha256, bytes: asset.byteSize })), extractedContext: solutionContext };
        const lock = await tx.assignmentSubmission.updateMany({ where: { id: submission.id, status: expectedStatus, version: submission.version }, data: { status: SubmissionStatus.LOCKED, lockedAt: submission.lockedAt ?? now } });
        if (lock.count !== 1) throw new AttemptPolicyError("SUBMISSION_CHANGED", "Solution changed. Return to the assignment.");
        const claimed = await tx.assignmentInterviewAttempt.updateMany({ where: { id: attempt.id, status: InterviewAttemptStatus.CREATED, socketEpoch: attempt.socketEpoch }, data: { status: InterviewAttemptStatus.IN_PROGRESS, startedAt: now, lastActivityAt: now, slotConsumedAt: now, assignmentSnapshot: assignmentSnapshot as never, submissionSnapshot: submissionSnapshot as never, sessionPhase: "OPENING", socketEpoch: { increment: 1 }, activeSocketId: input.socketId, socketLeaseExpiresAt: new Date(now.getTime() + 30_000), resumeUntil: new Date(now.getTime() + 120_000), finishBy: new Date(now.getTime() + assignment.maxDurationMinutes * 60_000) } });
        if (claimed.count !== 1) throw new AttemptPolicyError("SESSION_CHANGED", "Session changed. Return to the assignment.");
        await tx.assignmentParticipant.update({ where: { id: participant.id }, data: { status: AssignmentParticipantStatus.IN_PROGRESS } });
        return { id: attempt.id, epoch: attempt.socketEpoch + 1, status: InterviewAttemptStatus.IN_PROGRESS, finishBy: new Date(now.getTime() + assignment.maxDurationMinutes * 60_000), assignmentSnapshot, submissionSnapshot, questionPlan: attempt.questionPlan, progress: attempt.progress, currentQuestionSequence: 0, pendingAssistantSequence: null };
      }, { isolationLevel: "Serializable", timeout: 10_000 });
    } catch (error) {
      if ((error as { code?: string }).code === "P2034" && retry < 2) continue;
      throw error;
    }
  }
  throw new AttemptPolicyError("ACTIVATION_BUSY", "Could not start this interview. Please retry.", 503);
}
