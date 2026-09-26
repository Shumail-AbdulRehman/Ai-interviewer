import { prisma } from "../lib/prisma.js";
import { EvaluationStatus, InterviewAttemptStatus } from "../generated/prisma/enums.js";

export async function reconcileEvaluationJobs(limit = 25): Promise<{ recovered: number; redispatched: number }> {
  const now = new Date();
  const stale = await prisma.interviewEvaluation.findMany({ where: { status: EvaluationStatus.PROCESSING, processingLeaseUntil: { lt: now } }, select: { attemptId: true, generation: true }, take: limit });
  let recovered = 0;
  for (const item of stale) {
    const changed = await prisma.interviewEvaluation.updateMany({ where: { attemptId: item.attemptId, generation: item.generation, status: EvaluationStatus.PROCESSING, processingLeaseUntil: { lt: now } }, data: { status: EvaluationStatus.QUEUED, processingLeaseUntil: null } });
    if (changed.count) {
      await prisma.evaluationOutbox.updateMany({ where: { attemptId: item.attemptId, generation: item.generation, eventType: "EVALUATE_ATTEMPT" }, data: { dispatchedAt: null, retryAt: null } });
      recovered += 1;
    }
  }
  const pending = await prisma.interviewEvaluation.findMany({ where: { status: EvaluationStatus.QUEUED, attempt: { status: InterviewAttemptStatus.COMPLETED }, outboxEvents: { some: { dispatchedAt: { lt: new Date(now.getTime() - 120_000) } } } }, select: { attemptId: true, generation: true }, take: limit });
  let redispatched = 0;
  for (const item of pending) {
    const changed = await prisma.evaluationOutbox.updateMany({ where: { attemptId: item.attemptId, generation: item.generation, eventType: "EVALUATE_ATTEMPT", dispatchedAt: { lt: new Date(now.getTime() - 120_000) } }, data: { dispatchedAt: null, retryAt: null } });
    redispatched += changed.count;
  }
  return { recovered, redispatched };
}
