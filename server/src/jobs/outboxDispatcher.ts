import { PgBoss } from "pg-boss";
import { prisma } from "../lib/prisma.js";

export const EVALUATION_QUEUE = "assignment-evaluation";
type ClaimedOutbox = { id: string; attemptId: string; generation: number };

/** Row leases use SKIP LOCKED so multiple dispatchers do not claim the same event. */
export async function dispatchEvaluationOutbox(boss: PgBoss, limit = 25): Promise<number> {
  const rows = await prisma.$queryRaw<ClaimedOutbox[]>`
    UPDATE "EvaluationOutbox" AS target SET "retryAt" = NOW() + INTERVAL '60 seconds'
    WHERE target."id" IN (
      SELECT "id" FROM "EvaluationOutbox"
      WHERE "dispatchedAt" IS NULL AND ("retryAt" IS NULL OR "retryAt" <= NOW())
      ORDER BY "createdAt" ASC LIMIT ${limit} FOR UPDATE SKIP LOCKED
    )
    RETURNING target."id", target."attemptId", target."generation"
  `;
  let dispatched = 0;
  for (const row of rows) {
    try {
      // The evaluation row is the idempotency guard. A queue singleton can silently
      // suppress a legitimate retry within its window and strand a QUEUED row.
      await boss.send(EVALUATION_QUEUE, { attemptId: row.attemptId, generation: row.generation });
      await prisma.evaluationOutbox.updateMany({ where: { id: row.id, dispatchedAt: null }, data: { dispatchedAt: new Date(), retryAt: null } });
      dispatched += 1;
    } catch (error) {
      console.error("Evaluation dispatch failed", { outboxId: row.id, code: "QUEUE_UNAVAILABLE" });
      await prisma.evaluationOutbox.updateMany({ where: { id: row.id, dispatchedAt: null }, data: { retryCount: { increment: 1 }, retryAt: new Date(Date.now() + 30_000) } });
    }
  }
  return dispatched;
}
