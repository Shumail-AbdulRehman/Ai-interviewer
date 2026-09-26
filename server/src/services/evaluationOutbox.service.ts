import { prisma } from "../lib/prisma.js";
import { AssignmentParticipantStatus, AttemptMessageKind, EvaluationStatus, InterviewAttemptStatus, MessageRole } from "../generated/prisma/enums.js";

export const EVALUATION_EVENT = "EVALUATE_ATTEMPT";

/** Called after a matching CLOSING playback ack. Completion and queue handoff commit together. */
export async function completeAssignmentAttempt(attemptId: string, epoch: number, closingSequence: number): Promise<{ completed: boolean }> {
  for (let retry = 0; retry < 3; retry += 1) {
    try {
      return await prisma.$transaction(async tx => {
        const attempt = await tx.assignmentInterviewAttempt.findUnique({ where: { id: attemptId }, select: { id: true, participantId: true, status: true, socketEpoch: true, assignmentSnapshot: true, submissionSnapshot: true } });
        if (!attempt) return { completed: false };
        if (attempt.status === InterviewAttemptStatus.COMPLETED) return { completed: true };
        if (attempt.status !== InterviewAttemptStatus.IN_PROGRESS && attempt.status !== InterviewAttemptStatus.COMPLETING) return { completed: false };
        if (attempt.socketEpoch !== epoch || !attempt.assignmentSnapshot || !attempt.submissionSnapshot) return { completed: false };
        const closing = await tx.assignmentInterviewMessage.findUnique({ where: { attemptId_sequence: { attemptId, sequence: closingSequence } }, select: { role: true, kind: true, audioPlayedAt: true } });
        if (!closing || closing.role !== MessageRole.ASSISTANT || closing.kind !== AttemptMessageKind.CLOSING || !closing.audioPlayedAt) return { completed: false };
        const snapshot = attempt.assignmentSnapshot as { revision?: unknown };
        const rubricVersion = typeof snapshot.revision === "number" && Number.isInteger(snapshot.revision) ? snapshot.revision : 1;
        const changed = await tx.assignmentInterviewAttempt.updateMany({ where: { id: attemptId, socketEpoch: epoch, status: { in: [InterviewAttemptStatus.IN_PROGRESS, InterviewAttemptStatus.COMPLETING] } }, data: { status: InterviewAttemptStatus.COMPLETED, sessionPhase: "COMPLETED", endedAt: new Date(), activeSocketId: null, socketLeaseExpiresAt: null, resumeUntil: null, pendingAssistantSequence: null } });
        if (changed.count !== 1) return { completed: false };
        await tx.assignmentParticipant.updateMany({ where: { id: attempt.participantId }, data: { status: AssignmentParticipantStatus.COMPLETED, completedAt: new Date() } });
        await tx.interviewEvaluation.upsert({ where: { attemptId }, create: { attemptId, generation: 1, status: EvaluationStatus.QUEUED, rubricVersion }, update: {} });
        await tx.evaluationOutbox.createMany({ data: [{ attemptId, generation: 1, eventType: EVALUATION_EVENT }], skipDuplicates: true });
        return { completed: true };
      }, { isolationLevel: "Serializable", timeout: 10_000 });
    } catch (error) {
      if ((error as { code?: string }).code === "P2034" && retry < 2) continue;
      throw error;
    }
  }
  return { completed: false };
}

/** A teacher retry creates exactly one new generation while FAILED; queued/running clicks coalesce. */
export async function retryEvaluation(attemptId: string): Promise<{ status: EvaluationStatus; generation: number }> {
  for (let retry = 0; retry < 3; retry += 1) {
    try {
      return await prisma.$transaction(async tx => {
        const attempt = await tx.assignmentInterviewAttempt.findUnique({ where: { id: attemptId }, select: { status: true, evaluation: { select: { status: true, generation: true } } } });
        if (!attempt || attempt.status !== InterviewAttemptStatus.COMPLETED || !attempt.evaluation) throw new Error("EVALUATION_NOT_AVAILABLE");
        if (attempt.evaluation.status !== EvaluationStatus.FAILED) return { status: attempt.evaluation.status, generation: attempt.evaluation.generation };
        const generation = attempt.evaluation.generation + 1;
        const changed = await tx.interviewEvaluation.updateMany({ where: { attemptId, generation: attempt.evaluation.generation, status: EvaluationStatus.FAILED }, data: { generation, status: EvaluationStatus.QUEUED, retryCount: 0, processingLeaseUntil: null, failureCode: null, failureReason: null, evaluatedAt: null } });
        if (changed.count !== 1) throw new Error("EVALUATION_CHANGED");
        await tx.evaluationOutbox.create({ data: { attemptId, generation, eventType: EVALUATION_EVENT } });
        return { status: EvaluationStatus.QUEUED, generation };
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (((error as { code?: string }).code === "P2034" || (error instanceof Error && error.message === "EVALUATION_CHANGED")) && retry < 2) continue;
      throw error;
    }
  }
  throw new Error("EVALUATION_BUSY");
}
