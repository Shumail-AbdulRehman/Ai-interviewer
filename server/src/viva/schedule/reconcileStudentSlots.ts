import type { Prisma } from "../../generated/prisma/client.js";
import type { scheduleStudents } from "./scheduleStudents.js";

type ReconcileStudentSlotsDeps = {
  db: {
    assignment: {
      findMany(args: { where: Prisma.AssignmentWhereInput; select: { id: true } }): Promise<{ id: string }[]>;
    };
  };
  schedule: ReturnType<typeof scheduleStudents>;
  now(): Date;
  onError(assignmentId: string): void;
};

export function createStudentSlotReconciler({ db, schedule, now, onError }: ReconcileStudentSlotsDeps) {
  return async ({ assignmentId, classroomId }: { assignmentId?: string; classroomId?: string } = {}) => {
    const assignments = await db.assignment.findMany({
      where: {
        id: assignmentId,
        classroomId,
        prepareStatus: "READY",
        status: "PUBLISHED",
        interviewFrom: { not: null },
        interviewTo: { not: null },
        dueAt: { gt: now() },
      },
      select: { id: true },
    });
    let scheduled = 0;
    let failed = 0;
    for (const { id } of assignments) {
      try {
        scheduled += (await schedule({ assignmentId: id })).created;
      } catch {
        failed++;
        onError(id);
      }
    }
    return { assignments: assignments.length, scheduled, failed };
  };
}
