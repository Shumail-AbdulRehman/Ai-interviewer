import { prisma } from "../lib/prisma.js";
import { EvaluationStatus, InterviewAttemptStatus } from "../generated/prisma/enums.js";
import { evaluateAssignmentInterview, InvalidEvaluationError } from "../services/evaluation.service.js";

export const EVALUATION_LEASE_MS = 300_000;
export const MAX_EVALUATION_ATTEMPTS = 3;

export async function processEvaluationJob(attemptId: string, generation: number): Promise<"ready" | "queued" | "failed" | "skipped"> {
  const now = new Date();
  const leaseUntil = new Date(now.getTime() + EVALUATION_LEASE_MS);
  const claimed = await prisma.interviewEvaluation.updateMany({ where: { attemptId, generation, status: EvaluationStatus.QUEUED }, data: { status: EvaluationStatus.PROCESSING, processingLeaseUntil: leaseUntil } });
  if (claimed.count !== 1) return "skipped";
  try {
    const attempt = await prisma.assignmentInterviewAttempt.findUnique({ where: { id: attemptId }, select: { status: true, assignmentSnapshot: true, submissionSnapshot: true, questionPlan: true, progress: true, messages: { select: { sequence: true, role: true, content: true }, orderBy: { sequence: "asc" } } } });
    if (!attempt || attempt.status !== InterviewAttemptStatus.COMPLETED || !attempt.assignmentSnapshot || !attempt.submissionSnapshot) throw new InvalidEvaluationError("Completed interview snapshot is unavailable.");
    const snapshot = attempt.assignmentSnapshot as { rubric?: unknown; blueprint?: unknown };
    const { result, model } = await evaluateAssignmentInterview({ rubric: snapshot.rubric, blueprint: snapshot.blueprint, questionPlan: { plan: attempt.questionPlan, progress: attempt.progress }, messages: attempt.messages });
    const updated = await prisma.interviewEvaluation.updateMany({ where: { attemptId, generation, status: EvaluationStatus.PROCESSING, processingLeaseUntil: leaseUntil }, data: { status: EvaluationStatus.READY, processingLeaseUntil: null, result: result as never, model, evaluatedAt: new Date(), failureCode: null, failureReason: null } });
    return updated.count === 1 ? "ready" : "skipped";
  } catch (error) {
    const evaluation = await prisma.interviewEvaluation.findUnique({ where: { attemptId }, select: { generation: true, retryCount: true, status: true, processingLeaseUntil: true } });
    if (!evaluation || evaluation.generation !== generation || evaluation.status !== EvaluationStatus.PROCESSING || evaluation.processingLeaseUntil?.getTime() !== leaseUntil.getTime()) return "skipped";
    const retryCount = evaluation.retryCount + 1;
    const code = error instanceof InvalidEvaluationError ? "INVALID_EVALUATION" : "EVALUATOR_UNAVAILABLE";
    const terminal = retryCount >= MAX_EVALUATION_ATTEMPTS || error instanceof InvalidEvaluationError;
    await prisma.$transaction(async tx => {
      const changed = await tx.interviewEvaluation.updateMany({ where: { attemptId, generation, status: EvaluationStatus.PROCESSING, processingLeaseUntil: leaseUntil }, data: { status: terminal ? EvaluationStatus.FAILED : EvaluationStatus.QUEUED, processingLeaseUntil: null, retryCount, failureCode: code, failureReason: null } });
      if (changed.count !== 1 || terminal) return;
      const delayMs = Math.min(120_000, 10_000 * 2 ** (retryCount - 1));
      await tx.evaluationOutbox.updateMany({ where: { attemptId, generation, eventType: "EVALUATE_ATTEMPT" }, data: { dispatchedAt: null, retryAt: new Date(Date.now() + delayMs), retryCount } });
    });
    return terminal ? "failed" : "queued";
  }
}
