import type { Prisma } from "../../generated/prisma/client.js";
import type { StudentInterviewCard, StudentInterviews } from "../contracts/dto.js";
import { topicGuideSchema } from "../contracts/topicGuide.js";
import { interviewBudget } from "../live/interviewBudget.js";
import { interviewTimes } from "../live/offlineTime.js";
import { startWindowClosesAt } from "../../services/interviewPolicy.service.js";
import { remainingGrantAttempts } from "../../services/participantPolicy.service.js";

export const studentInterviewSelect = {
  assignment: { select: { id: true, title: true, status: true, dueAt: true, topicGuide: true, classroom: { select: { id: true, name: true } } } },
  grants: {
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true, type: true, revokedAt: true, slotStartsAt: true, opensAt: true, closesAt: true, maxAttempts: true,
      attempts: {
        orderBy: { attemptNumber: "desc" },
        select: {
          id: true, status: true, startedAt: true, endedAt: true, disconnections: true, disconnectedAt: true, resumeUntil: true, finishBy: true, socketEpoch: true,
          reservationExpiresAt: true, slotConsumedAt: true, slotRefundedAt: true,
          evaluation: { select: { status: true } },
        },
      },
    },
  },
} satisfies Prisma.AssignmentParticipantSelect;

export type StudentInterviewRow = Prisma.AssignmentParticipantGetPayload<{ select: typeof studentInterviewSelect }>;
type Grant = StudentInterviewRow["grants"][number];
type Attempt = Grant["attempts"][number];

export function studentInterviewWhere(studentId: string): Prisma.AssignmentParticipantWhereInput {
  return {
    studentId,
    assignment: {
      OR: [{ prepareStatus: "PREPARING", status: "DRAFT" }, { prepareStatus: "READY", status: { not: "DRAFT" } }],
      classroom: { memberships: { some: { userId: studentId, role: "STUDENT", status: "ACTIVE" } } },
    },
  };
}

function finishedStudentAttempt(grant: Grant) {
  return grant.attempts.find(attempt => attempt.status === "COMPLETED" || attempt.evaluation?.status === "READY");
}

function resumableStudentAttempt(grant: Grant, now: Date) {
  for (const attempt of grant.attempts) {
    const { status, startedAt, resumeUntil, finishBy } = attempt;
    if (status !== "IN_PROGRESS" || !startedAt || !resumeUntil || !finishBy) continue;

    const rejoinUntil = resumeUntil < finishBy ? resumeUntil : finishBy;
    if (now < rejoinUntil) return { attempt, rejoinUntil };
  }
}

export function studentWithoutGrantState(row: StudentInterviewRow, now: Date) {
  if (row.grants.length > 0) return;
  if (now >= row.assignment.dueAt) return "closed";
  if (row.assignment.status === "DRAFT") return "preparing";
}

/** Grants are newest first. A newer legacy slot supersedes older slots on the same assignment. */
export function studentInterviewAccess(row: { assignment: { dueAt: Date }; grants: readonly Grant[] }, now: Date) {
  const grants = row.grants.filter(grant => grant.revokedAt === null);
  const legacyGrant = grants.find(grant => grant.slotStartsAt !== null);
  const eligibleGrants = grants.filter(grant => grant.slotStartsAt === null || grant === legacyGrant);
  const access = eligibleGrants.map(grant => {
    const closesAt = startWindowClosesAt(row.assignment, grant);
    const window: "closed" | "preparing" | "open" = now >= closesAt ? "closed" : now < grant.opensAt ? "preparing" : "open";
    const completed = finishedStudentAttempt(grant);
    const resumable = completed ? undefined : resumableStudentAttempt(grant, now);
    const unfinished = grant.attempts.find(attempt => attempt.status === "IN_PROGRESS" || attempt.status === "COMPLETING");
    const reserved = grant.attempts.find(attempt => attempt.status === "CREATED"
      && attempt.reservationExpiresAt && attempt.reservationExpiresAt > now);
    const available = !completed && !unfinished && remainingGrantAttempts(grant, now) + Number(!!reserved) > 0;

    return { grant, closesAt, window, completed, resumable, unfinished, available };
  });

  return access.find(item => item.resumable || (item.available && item.window === "open"))
    ?? access.find(item => item.available && item.window === "preparing")
    ?? access.find(item => item.completed)
    ?? access.at(0);
}

export function buildStudentInterviews(rows: readonly StudentInterviewRow[], now: Date): StudentInterviews {
  return rows.flatMap((row): StudentInterviews => {
    const access = studentInterviewAccess(row, now);
    const ungrantedState = studentWithoutGrantState(row, now);
    if (!access && !ungrantedState) return [];

    const { grant, completed, resumable } = access ?? {};
    const isRetake = grant?.type === "RETAKE";
    let state: StudentInterviewCard["state"] = ungrantedState ?? "closed";
    if (completed) state = "done";
    else if (resumable) state = "in_progress";
    else if (access?.available && row.assignment.status === "PUBLISHED") {
      state = access.window === "open" && isRetake ? "retake_open" : access.window;
    }
    const durationSec = completed ? interviewTimes(completed).durationSec : null;
    const { id, title, classroom, topicGuide } = row.assignment;
    const guide = topicGuideSchema.safeParse(topicGuide);

    return [{
      assignment: { id, title, course: classroom.name, classroomId: classroom.id },
      slotStartsAt: grant?.slotStartsAt?.toISOString() ?? null,
      opensAt: grant?.opensAt.toISOString() ?? null,
      closesAt: (access?.closesAt ?? row.assignment.dueAt).toISOString(),
      isRetake,
      ...(resumable && { rejoinUntil: resumable.rejoinUntil.toISOString() }),
      state,
      ...(guide.success && { estimatedDurationSec: interviewBudget(guide.data).targetSec }),
      durationSec,
    }];
  }).sort((a, b) => {
    const aOpen = a.state === "open" || a.state === "retake_open";
    const bOpen = b.state === "open" || b.state === "retake_open";
    return Number(bOpen) - Number(aOpen) || a.closesAt.localeCompare(b.closesAt)
      || a.assignment.id.localeCompare(b.assignment.id);
  });
}

export type StudentInterviewListDb = {
  assignmentParticipant: {
    findMany(args: { where: Prisma.AssignmentParticipantWhereInput; select: typeof studentInterviewSelect }):
      Promise<StudentInterviewRow[]>;
  };
};

export function createStudentInterviews({ db, now }: { db: StudentInterviewListDb; now(): Date }) {
  return async (studentId: string): Promise<StudentInterviews> => {
    const rows = await db.assignmentParticipant.findMany({
      where: studentInterviewWhere(studentId),
      select: studentInterviewSelect,
    });
    return buildStudentInterviews(rows, now());
  };
}
