import type { PgBoss } from "pg-boss";
import type { Prisma, PrismaClient } from "../generated/prisma/client.js";
import { markAttemptRetryOptions } from "../viva/jobs/markAttemptJob.js";
import { VIVA_MARK_EVENT, VIVA_MARK_QUEUE } from "../viva/queues.js";

export const EVALUATION_QUEUE = "assignment-evaluation";
type ClaimedOutbox = { id: string; attemptId: string; generation: number; eventType: string };
type OutboxDispatcherDeps = {
  db: Pick<PrismaClient, "$queryRaw"> & {
    evaluationOutbox: {
      updateMany(query: Prisma.EvaluationOutboxUpdateManyArgs): Promise<{ count: number }>;
    };
  };
  boss: Pick<PgBoss, "send">;
  now(): Date;
};

/** Row leases use SKIP LOCKED so multiple dispatchers do not claim the same event. */
export function createEvaluationOutboxDispatcher({ db, boss, now }: OutboxDispatcherDeps) {
  return async (limit = 25): Promise<number> => {
    const rows = await db.$queryRaw<ClaimedOutbox[]>`
      UPDATE "EvaluationOutbox" AS target SET "retryAt" = NOW() + INTERVAL '60 seconds'
      WHERE target."id" IN (
        SELECT "id" FROM "EvaluationOutbox"
        WHERE "dispatchedAt" IS NULL AND ("retryAt" IS NULL OR "retryAt" <= NOW())
        ORDER BY "createdAt" ASC LIMIT ${limit} FOR UPDATE SKIP LOCKED
      )
      RETURNING target."id", target."attemptId", target."generation", target."eventType"
    `;
    let dispatched = 0;
    for (const row of rows) {
      const payload = { attemptId: row.attemptId, generation: row.generation };
      const where = { id: row.id, dispatchedAt: null };
      try {
        // The evaluation row is the idempotency guard. A queue singleton can silently
        // suppress a legitimate retry within its window and strand a QUEUED row.
        const jobId = row.eventType === VIVA_MARK_EVENT
          ? await boss.send(VIVA_MARK_QUEUE, payload, markAttemptRetryOptions)
          : await boss.send(EVALUATION_QUEUE, payload);
        if (!jobId) throw new Error("QUEUE_UNAVAILABLE");
        await db.evaluationOutbox.updateMany({ where, data: { dispatchedAt: now(), retryAt: null } });
        dispatched += 1;
      } catch {
        console.error("Evaluation dispatch failed", { outboxId: row.id, code: "QUEUE_UNAVAILABLE" });
        await db.evaluationOutbox.updateMany({
          where,
          data: { retryCount: { increment: 1 }, retryAt: new Date(now().getTime() + 30_000) },
        });
      }
    }
    return dispatched;
  };
}

export async function dispatchEvaluationOutbox(boss: PgBoss, limit = 25): Promise<number> {
  const { prisma } = await import("../lib/prisma.js");
  return createEvaluationOutboxDispatcher({ db: prisma, boss, now: () => new Date() })(limit);
}
