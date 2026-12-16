import type { QueueOptions } from "pg-boss";
import type { Prisma } from "../../generated/prisma/client.js";
import type { markAttempt } from "../marking/markAttempt.js";
import { markAttemptPayloadSchema } from "../queues.js";

const MAX_MARK_ATTEMPTS = 3;
const MARKING_FAILED = "MARKING_FAILED";

export const markAttemptRetryOptions = {
  retryLimit: MAX_MARK_ATTEMPTS - 1,
  retryDelay: 30,
  retryBackoff: true,
  retryDelayMax: 120,
  expireInSeconds: 240,
} satisfies QueueOptions;

export type MarkAttemptJobDeps = {
  db: {
    interviewEvaluation: {
      findUnique(query: {
        where: { attemptId: string };
        select: { status: true; generation: true; retryCount: true };
      }): Promise<Pick<Prisma.InterviewEvaluationGetPayload<object>, "status" | "generation" | "retryCount"> | null>;
      updateMany(query: Prisma.InterviewEvaluationUpdateManyArgs): Promise<{ count: number }>;
    };
  };
  mark: ReturnType<typeof markAttempt>;
};

export function markAttemptJob({ db, mark }: MarkAttemptJobDeps) {
  return async (data: unknown): Promise<"ready" | "skipped" | "failed"> => {
    const { attemptId, generation } = markAttemptPayloadSchema.parse(data);
    const evaluation = await db.interviewEvaluation.findUnique({
      where: { attemptId },
      select: { status: true, generation: true, retryCount: true },
    });
    if (evaluation?.generation !== generation || evaluation.status !== "QUEUED") return "skipped";

    // Only a QUEUED evaluation can be claimed, including when pg-boss delivers duplicates.
    const current = { attemptId, generation, retryCount: evaluation.retryCount };
    const claimed = await db.interviewEvaluation.updateMany({
      where: { ...current, status: "QUEUED" },
      data: { status: "PROCESSING", processingLeaseUntil: null },
    });
    if (claimed.count !== 1) return "skipped";

    try {
      return await mark({ attemptId, generation });
    } catch {
      const terminal = evaluation.retryCount + 1 >= MAX_MARK_ATTEMPTS;
      const changed = await db.interviewEvaluation.updateMany({
        where: { ...current, status: "PROCESSING" },
        data: {
          status: terminal ? "FAILED" : "QUEUED",
          retryCount: { increment: 1 },
          failureCode: terminal ? MARKING_FAILED : null,
          failureReason: null,
        },
      });
      if (changed.count !== 1) return "skipped";
      if (terminal) return "failed";
      throw new Error(MARKING_FAILED);
    }
  };
}
