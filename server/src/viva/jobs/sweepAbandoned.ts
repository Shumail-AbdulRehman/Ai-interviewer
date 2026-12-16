import type { PgBoss } from "pg-boss";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { VIVA_MARK_EVENT, VIVA_MARK_QUEUE, type MarkAttemptPayload } from "../queues.js";
import { abandonedAttemptWhere, completeAttempt } from "./completeAttempt.js";

const STUCK_MARKING_MS = 10 * 60_000;
const SWEEP_BATCH_SIZE = 25;

export type SweepAbandonedDeps = {
  db: Pick<PrismaClient, "$transaction" | "assignmentInterviewAttempt" | "interviewEvaluation" | "evaluationOutbox">;
  boss: Pick<PgBoss, "findJobs">;
};

export function sweepAbandoned({ db, boss }: SweepAbandonedDeps) {
  return async ({ now }: { now: Date }): Promise<{ abandoned: number; requeued: number }> => {
    const vivaAttempt = {
      participant: { assignment: { prepareStatus: "READY" } },
    } satisfies Prisma.AssignmentInterviewAttemptWhereInput;
    const finish = completeAttempt({ db, now: () => now });
    const attempts = await db.assignmentInterviewAttempt.findMany({
      where: abandonedAttemptWhere(now),
      orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
      select: { id: true },
      take: SWEEP_BATCH_SIZE,
    });
    let abandoned = 0;
    for (const { id } of attempts) {
      const result = await finish({ attemptId: id, reason: "abandoned" });
      if (result.completed) abandoned += 1;
    }

    const evaluations = await db.interviewEvaluation.findMany({
      where: {
        status: { in: ["QUEUED", "PROCESSING"] },
        updatedAt: { lt: new Date(now.getTime() - STUCK_MARKING_MS) },
        attempt: { ...vivaAttempt, status: { in: ["COMPLETED", "TECHNICAL_FAILURE"] } },
      },
      select: { attemptId: true, generation: true, status: true, updatedAt: true },
    });

    let requeued = 0;
    for (const evaluation of evaluations) {
      const { attemptId, generation } = evaluation;
      const outbox = await db.evaluationOutbox.findUnique({
        where: { attemptId_generation_eventType: { attemptId, generation, eventType: VIVA_MARK_EVENT } },
        select: { dispatchedAt: true },
      });
      if (outbox?.dispatchedAt === null) continue;

      const jobs = await boss.findJobs<MarkAttemptPayload>(VIVA_MARK_QUEUE, { data: { attemptId, generation } });
      if (jobs.some(job => job.state === "created" || job.state === "retry" || job.state === "active")) continue;

      const recovered = await db.$transaction(async tx => {
        const changed = await tx.interviewEvaluation.updateMany({
          where: evaluation,
          data: { status: "QUEUED", generation: { increment: 1 }, processingLeaseUntil: null },
        });
        if (changed.count !== 1) return false;
        // A new generation fences off deliveries from the lost job and gives the outbox a fresh unique key.
        await tx.evaluationOutbox.create({ data: { attemptId, generation: generation + 1, eventType: VIVA_MARK_EVENT } });
        return true;
      });
      if (recovered) requeued += 1;
    }
    return { abandoned, requeued };
  };
}
