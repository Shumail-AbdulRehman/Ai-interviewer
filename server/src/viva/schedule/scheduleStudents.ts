import { Prisma } from "../../generated/prisma/client.js";
import { openWindowGrantRows } from "./openWindowGrants.js";

const assignmentSelect = {
  classroomId: true,
  createdAt: true,
  status: true,
  prepareStatus: true,
  interviewFrom: true,
  interviewTo: true,
  dailyStartMinute: true,
  dailyEndMinute: true,
  dueAt: true,
  publishedAt: true,
} as const satisfies Prisma.AssignmentSelect;

const participantSelect = {
  id: true,
  studentId: true,
  assignedAt: true,
  grants: { select: { type: true } },
} as const satisfies Prisma.AssignmentParticipantSelect;

type ScheduleTransaction = {
  assignment: {
    findUnique(args: { where: { id: string }; select: typeof assignmentSelect }):
      Promise<Prisma.AssignmentGetPayload<{ select: typeof assignmentSelect }> | null>;
    updateMany(args: {
      where: Prisma.AssignmentWhereInput;
      data: Prisma.AssignmentUpdateManyMutationInput;
    }): Promise<{ count: number }>;
  };
  classroomMembership: {
    findMany(args: {
      where: Prisma.ClassroomMembershipWhereInput;
      select: { userId: true; joinedAt: true; updatedAt: true };
    }): Promise<{ userId: string; joinedAt: Date; updatedAt: Date }[]>;
  };
  assignmentParticipant: {
    createMany(args: { data: Prisma.AssignmentParticipantCreateManyInput[]; skipDuplicates: true }): Promise<{ count: number }>;
    findMany(args: { where: Prisma.AssignmentParticipantWhereInput; select: typeof participantSelect }):
      Promise<Prisma.AssignmentParticipantGetPayload<{ select: typeof participantSelect }>[]>;
  };
  interviewAccessGrant: {
    createMany(args: { data: Prisma.InterviewAccessGrantCreateManyInput[] }): Promise<{ count: number }>;
  };
};

export type ScheduleStudentsDeps = {
  db: {
    $transaction<T>(work: (tx: ScheduleTransaction) => Promise<T>, options: {
      isolationLevel: "Serializable";
      timeout: number;
    }): Promise<T>;
  };
  now(): Date;
};

export type ScheduleStudentsInput = {
  assignmentId: string;
  publish?: { version: number; prepareAttempts: number; signal?: AbortSignal };
};

export function scheduleStudents({ db, now }: ScheduleStudentsDeps) {
  return async ({ assignmentId, publish }: ScheduleStudentsInput) => {
    for (let retries = 0; ; retries++) {
      try {
        publish?.signal?.throwIfAborted();
        return await db.$transaction(async tx => {
          const assignment = await tx.assignment.findUnique({
            where: { id: assignmentId },
            select: assignmentSelect,
          });
          if (!assignment?.interviewFrom || !assignment.interviewTo) return { created: 0, skipped: 0 };
          if (!publish && (assignment.prepareStatus !== "READY" || assignment.status !== "PUBLISHED")) {
            return { created: 0, skipped: 0 };
          }
          const currentTime = now();
          const { dailyStartMinute, dailyEndMinute, dueAt } = assignment;
          const hasLegacySchedule = dailyStartMinute !== null || dailyEndMinute !== null;
          const publishedAt = publish ? currentTime : assignment.publishedAt ?? currentTime;
          if (publish) {
            publish.signal?.throwIfAborted();
            const { count } = await tx.assignment.updateMany({
              where: {
                id: assignmentId, version: publish.version, prepareAttempts: publish.prepareAttempts,
                status: "DRAFT", prepareStatus: "PREPARING", prepareStep: "PUBLISH",
              },
              data: {
                status: "PUBLISHED", prepareStatus: "READY", prepareStep: "DONE", prepareError: Prisma.DbNull,
                publishedAt, ...(!hasLegacySchedule ? { opensAt: publishedAt } : {}),
              },
            });
            if (count !== 1) return { created: 0, skipped: 0 };
          }
          if (currentTime >= dueAt) {
            publish?.signal?.throwIfAborted();
            return { created: 0, skipped: 0 };
          }

          const members = await tx.classroomMembership.findMany({
            where: { classroomId: assignment.classroomId, role: "STUDENT", status: "ACTIVE" },
            select: { userId: true, joinedAt: true, updatedAt: true },
          });
          const participants = await tx.assignmentParticipant.findMany({ where: { assignmentId }, select: participantSelect });
          const enrolled = new Set(participants.map(({ studentId }) => studentId));
          // Legacy schedules allowed a selected roster. Keep its exclusions for students who were already active.
          const late = members.filter(({ userId, joinedAt, updatedAt }) => !enrolled.has(userId)
            && (!hasLegacySchedule || joinedAt >= assignment.createdAt || updatedAt >= assignment.createdAt));
          if (late.length > 0) {
            await tx.assignmentParticipant.createMany({
              data: late.map(({ userId }) => ({ assignmentId, studentId: userId, assignedAt: currentTime, status: "UPCOMING" })),
              skipDuplicates: true,
            });
            participants.push(...(await tx.assignmentParticipant.findMany({
              where: { assignmentId, studentId: { in: late.map(({ userId }) => userId) } },
              select: participantSelect,
            })));
          }
          const data = openWindowGrantRows(participants, publishedAt, dueAt);
          const { count } = data.length ? await tx.interviewAccessGrant.createMany({ data }) : { count: 0 };
          publish?.signal?.throwIfAborted();
          return { created: count, skipped: participants.length - count };
        }, { isolationLevel: "Serializable", timeout: 10_000 });
      } catch (error) {
        const conflict = typeof error === "object" && error !== null && "code" in error && error.code === "P2034";
        if (!conflict || retries >= 2) throw error;
      }
    }
  };
}
