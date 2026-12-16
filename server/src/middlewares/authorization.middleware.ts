import { prisma } from "../lib/prisma.js";
import { ClassroomRole, MembershipStatus } from "../generated/prisma/enums.js";

export async function requireClassroomTeacher(classroomId: string, userId: string) {
  const membership = await prisma.classroomMembership.findFirst({
    where: { classroomId, userId, role: ClassroomRole.TEACHER, status: MembershipStatus.ACTIVE },
  });
  if (!membership) throw new Error("FORBIDDEN_TEACHER");
  return membership;
}

export async function requireAssignmentStudent(assignmentId: string, userId: string) {
  const participant = await prisma.assignmentParticipant.findFirst({
    where: {
      assignmentId,
      studentId: userId,
      assignment: { classroom: { memberships: { some: {
        userId,
        role: ClassroomRole.STUDENT,
        status: MembershipStatus.ACTIVE,
      } } } },
    },
    include: { assignment: true, grants: { include: { attempts: { select: { status: true, reservationExpiresAt: true, slotConsumedAt: true, slotRefundedAt: true } } } } },
  });
  if (!participant) throw new Error("FORBIDDEN_STUDENT");
  return participant;
}

export async function requireAttemptTeacher(attemptId: string, userId: string) {
  const attempt = await prisma.assignmentInterviewAttempt.findFirst({
    where: { id: attemptId, participant: { assignment: { classroom: { memberships: { some: { userId, role: ClassroomRole.TEACHER, status: MembershipStatus.ACTIVE } } } } } },
    include: { participant: { include: { student: true, assignment: { include: { classroom: true } } } }, messages: { orderBy: { sequence: "asc" } }, evaluation: true },
  });
  if (!attempt) throw new Error("FORBIDDEN_TEACHER");
  return attempt;
}

export function isForbidden(error: unknown) {
  return error instanceof Error && error.message.startsWith("FORBIDDEN");
}
