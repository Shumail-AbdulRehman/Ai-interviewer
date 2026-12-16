import type { Prisma } from "../../generated/prisma/client.js";
import { VIVA_PREPARE_QUEUE } from "../queues.js";

const ENQUEUE_GRACE_MS = 2 * 60_000;

type StalledPreparationDeps = {
  db: {
    assignment: {
      findMany(args: {
        where: Prisma.AssignmentWhereInput;
        select: { id: true; version: true; updatedAt: true };
      }): Promise<{ id: string; version: number; updatedAt: Date }[]>;
      updateMany(args: {
        where: Prisma.AssignmentWhereInput;
        data: Prisma.AssignmentUpdateManyMutationInput;
      }): Promise<{ count: number }>;
    };
  };
  boss: { findJobs(queue: typeof VIVA_PREPARE_QUEUE, options: { key: string }): Promise<{ state: string }[]> };
  now(): Date;
};

export function sweepStalledPreparation({ db, boss, now }: StalledPreparationDeps) {
  return async () => {
    // Allow the HTTP path to enqueue after committing PREPARING.
    const assignments = await db.assignment.findMany({
      where: { prepareStatus: "PREPARING", updatedAt: { lt: new Date(now().getTime() - ENQUEUE_GRACE_MS) } },
      select: { id: true, version: true, updatedAt: true },
    });
    let failed = 0;
    for (const assignment of assignments) {
      const jobs = await boss.findJobs(VIVA_PREPARE_QUEUE, { key: assignment.id });
      if (jobs.some(job => job.state === "created" || job.state === "retry" || job.state === "active")) continue;
      const result = await db.assignment.updateMany({
        where: { ...assignment, prepareStatus: "PREPARING" },
        data: {
          prepareStatus: "FAILED",
          prepareError: { code: "PREPARE_INTERRUPTED", message: "Preparation was interrupted. Try again to resume." },
        },
      });
      failed += result.count;
    }
    return failed;
  };
}
