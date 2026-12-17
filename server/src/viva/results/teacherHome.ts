import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type { TeacherHome } from "../contracts/dto.js";
import type { TeacherCourse, TeacherCourses } from "../contracts/courseDto.js";
import { buildTeacherCourse, buildTeacherCourses, type CourseRow } from "./courseSummary.js";
import { buildClassView, summarizeTeacherAssignment, type TeacherAssignmentRow } from "./classView.js";
import { buildTopicsView, readTeacherTopicGuide } from "./topicsView.js";

type AttentionItem = TeacherHome["attention"][number];

export function buildTeacherHome(assignments: readonly TeacherAssignmentRow[], now: Date): TeacherHome {
  const attention: Record<AttentionItem["kind"], AttentionItem[]> = {
    missed_deadline: [], review: [], marking_failed: [], prepare_failed: [], ready: [],
  };
  const summaries = assignments.map(assignment => {
    const { header, participants } = summarizeTeacherAssignment(assignment, now);

    function add(kind: AttentionItem["kind"], text: string, names: string[] = [], count = names.length) {
      if (count > 0) attention[kind].push({ kind, assignmentId: assignment.id, count, names, text });
    }

    const missed = participants.filter(({ row }) => row.status === "missed_deadline").map(({ row }) => row.name);
    const review = participants.filter(({ row }) => row.needsReview).map(({ row }) => row.name);
    const markingFailed = participants.filter(participant => participant.markingFailed).map(({ row }) => row.name);
    if (header.deadlinePassed && header.state === "finished") {
      add("missed_deadline", `${missed.length} ${missed.length === 1 ? "student" : "students"} didn't take it before the deadline`, missed);
    }
    add("review", `${review.length} ${review.length === 1 ? "mark" : "marks"} flagged for a quick check`, review);
    add("marking_failed", `Marking failed for ${markingFailed.length} ${markingFailed.length === 1 ? "student" : "students"}`, markingFailed);
    if (header.state === "failed") add("prepare_failed", `Could not prepare ${assignment.title}`, [], 1);
    if (header.state === "scheduled" || (header.state === "open" && !header.taken && !header.inInterview && header.participants > 0)) {
      add("ready", `${assignment.title} is ready`, [], 1);
    }
    return header;
  });

  return {
    attention: [...attention.missed_deadline, ...attention.review, ...attention.marking_failed, ...attention.prepare_failed, ...attention.ready],
    assignments: summaries,
  };
}

const assignmentFields = {
  id: true,
  title: true,
  classroomId: true,
  interviewFrom: true,
  interviewTo: true,
  dueAt: true,
  status: true,
  prepareStatus: true,
  topicGuide: true,
} as const satisfies Prisma.AssignmentSelect;

const attemptFields = {
  id: true, attemptNumber: true, status: true, startedAt: true, endedAt: true, disconnections: true, disconnectedAt: true,
  reservationExpiresAt: true, slotConsumedAt: true, slotRefundedAt: true,
} as const satisfies Prisma.AssignmentInterviewAttemptSelect;

const evaluationFields = {
  status: true, aiScore: true, teacherScore: true, needsReview: true, reviewResolvedAt: true,
} as const satisfies Prisma.InterviewEvaluationSelect;

function participantFields<T extends Prisma.InterviewEvaluationSelect>(evaluation: T) {
  return {
    id: true,
    student: { select: { fullName: true, email: true } },
    grants: {
      select: {
        id: true, type: true, createdAt: true, opensAt: true, slotStartsAt: true, closesAt: true, revokedAt: true, maxAttempts: true,
        attempts: { select: { ...attemptFields, evaluation: { select: evaluation } } },
      },
    },
  } as const satisfies Prisma.AssignmentParticipantSelect;
}

const homeSelect = {
  ...assignmentFields,
  participants: {
    orderBy: { id: "asc" },
    select: participantFields(evaluationFields),
  },
} as const satisfies Prisma.AssignmentSelect;

const classSelect = {
  ...assignmentFields,
  participants: {
    select: participantFields({ ...evaluationFields, result: true }),
  },
} as const satisfies Prisma.AssignmentSelect;

const courseAssignmentSelect = {
  ...assignmentFields,
  participants: {
    select: { ...participantFields({ ...evaluationFields, result: true }), studentId: true },
  },
} as const satisfies Prisma.AssignmentSelect;

const activeStudents = { role: "STUDENT", status: "ACTIVE" } as const satisfies Prisma.ClassroomMembershipWhereInput;

const courseSelect = {
  id: true,
  name: true,
  courseCode: true,
  timezone: true,
  _count: {
    select: { memberships: { where: activeStudents }, joinRequests: { where: { status: "PENDING" } } },
  },
} as const satisfies Prisma.ClassroomSelect;

function toCourseRow({ _count, ...course }: Prisma.ClassroomGetPayload<{ select: typeof courseSelect }>): CourseRow {
  return { ...course, students: _count.memberships, joinRequests: _count.joinRequests };
}

const topicsSelect = {
  topicGuide: true,
  assets: {
    where: { ownerType: "ASSIGNMENT", mimeType: "application/pdf", deletedAt: null },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 1,
    select: { originalFilename: true },
  },
} satisfies Prisma.AssignmentSelect;

const vivaDates = { interviewFrom: { not: null }, interviewTo: { not: null } } satisfies Prisma.AssignmentWhereInput;

function toAssignmentRow<T extends Prisma.AssignmentGetPayload<{ select: typeof homeSelect }>>(record: T) {
  const { topicGuide, interviewFrom, interviewTo, ...fields } = record;
  if (!interviewFrom || !interviewTo) return null;
  return { ...fields, interviewFrom, interviewTo, guide: readTeacherTopicGuide(topicGuide) };
}

export class TeacherResultsError extends Error {
  constructor(public readonly code: "FORBIDDEN" | "NOT_FOUND" | "TOPICS_UNAVAILABLE", message: string) {
    super(message);
  }
}

export type TeacherResultsDeps = {
  db: Pick<PrismaClient, "assignment" | "classroom" | "classroomMembership">;
  canTeach(classroomId: string, userId: string): Promise<boolean>;
  now(): Date;
  timeZone: string;
};

function assignmentNotFound() {
  return new TeacherResultsError("NOT_FOUND", "Viva assignment not found.");
}

export function createTeacherResultsService({ db, canTeach, now, timeZone }: TeacherResultsDeps) {
  async function requireOwner(classroomId: string, userId: string) {
    const owner = await db.classroom.findFirst({ where: { id: classroomId, ownerId: userId }, select: { id: true } });
    if (!owner || !await canTeach(classroomId, userId)) {
      throw new TeacherResultsError("FORBIDDEN", "Classroom owner access required.");
    }
  }

  async function assignmentWhere(assignmentId: string, userId: string) {
    const assignment = await db.assignment.findUnique({
      where: { id: assignmentId, ...vivaDates },
      select: { classroomId: true },
    });
    if (!assignment) throw assignmentNotFound();
    await requireOwner(assignment.classroomId, userId);
    return { id: assignmentId, classroomId: assignment.classroomId, ...vivaDates };
  }

  return {
    async getCourses({ userId }: { userId: string }): Promise<TeacherCourses> {
      const records = await db.classroom.findMany({
        where: { ownerId: userId, memberships: { some: { userId, role: "TEACHER", status: "ACTIVE" } } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          ...courseSelect,
          assignments: { where: vivaDates, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: homeSelect },
        },
      });
      return buildTeacherCourses(records.map(({ assignments, ...record }) => ({
        ...toCourseRow(record),
        assignments: assignments.flatMap(assignment => toAssignmentRow(assignment) ?? []),
      })), now(), timeZone);
    },
    async getCourse({ classroomId, userId }: { classroomId: string; userId: string }): Promise<TeacherCourse> {
      await requireOwner(classroomId, userId);
      const [course, assignments, members] = await Promise.all([
        db.classroom.findUniqueOrThrow({ where: { id: classroomId }, select: courseSelect }),
        db.assignment.findMany({
          where: { classroomId, ...vivaDates },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: courseAssignmentSelect,
        }),
        db.classroomMembership.findMany({
          where: { classroomId, ...activeStudents },
          select: { id: true, joinedAt: true, user: { select: { id: true, fullName: true, email: true } } },
        }),
      ]);
      return buildTeacherCourse(
        toCourseRow(course),
        assignments.flatMap(assignment => toAssignmentRow(assignment) ?? []),
        members.map(({ id, joinedAt, user }) => ({
          membershipId: id, joinedAt, userId: user.id, fullName: user.fullName, email: user.email,
        })),
        now(),
      );
    },
    async getHome({ classroomId, userId }: { classroomId: string; userId: string }) {
      await requireOwner(classroomId, userId);
      const records = await db.assignment.findMany({
        where: { classroomId, ...vivaDates },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: homeSelect,
      });
      return buildTeacherHome(records.flatMap(record => {
        const assignment = toAssignmentRow(record);
        return assignment ? [assignment] : [];
      }), now());
    },
    async getClass({ assignmentId, userId }: { assignmentId: string; userId: string }) {
      const where = await assignmentWhere(assignmentId, userId);
      const record = await db.assignment.findUnique({ where, select: classSelect });
      const assignment = record && toAssignmentRow(record);
      if (!assignment) throw assignmentNotFound();
      return buildClassView(assignment, now());
    },
    async getTopics({ assignmentId, userId }: { assignmentId: string; userId: string }) {
      const where = await assignmentWhere(assignmentId, userId);
      const record = await db.assignment.findUnique({ where, select: topicsSelect });
      if (!record) throw assignmentNotFound();
      const guide = readTeacherTopicGuide(record.topicGuide);
      const pdf = record.assets[0];
      if (!guide || !pdf) {
        throw new TeacherResultsError("TOPICS_UNAVAILABLE", "Topics appear when preparation finishes.");
      }
      return buildTopicsView(guide, pdf.originalFilename);
    },
  };
}

export type TeacherResultsService = ReturnType<typeof createTeacherResultsService>;
