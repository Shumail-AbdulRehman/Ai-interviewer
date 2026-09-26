import { prisma } from "../src/lib/prisma.js";
import { AssignmentParticipantStatus, InterviewAttemptStatus, SubmissionStatus } from "../src/generated/prisma/enums.js";

const apply = process.argv.includes("--apply");
const placeholders = await prisma.assignmentInterviewAttempt.findMany({
  where: { status: InterviewAttemptStatus.CREATED, startedAt: null, messages: { none: {} } },
  select: { id: true, participantId: true, participant: { select: { assignment: { select: { classroomId: true } }, submission: { select: { id: true, status: true } } } } },
});
console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", placeholderCount: placeholders.length, attemptIds: placeholders.map(item => item.id) }));
if (apply) {
  for (const item of placeholders) {
    await prisma.$transaction(async tx => {
      const claimed = await tx.assignmentInterviewAttempt.updateMany({ where: { id: item.id, status: InterviewAttemptStatus.CREATED, startedAt: null, messages: { none: {} } }, data: { status: InterviewAttemptStatus.CANCELLED, failureCode: "LEGACY_PLACEHOLDER_REPAIR", endedAt: new Date() } });
      if (claimed.count !== 1) return;
      await tx.interviewSocketTicket.updateMany({ where: { attemptId: item.id, consumedAt: null }, data: { expiresAt: new Date() } });
      const otherRealAttempts = await tx.assignmentInterviewAttempt.count({ where: { participantId: item.participantId, id: { not: item.id }, status: { not: InterviewAttemptStatus.CANCELLED } } });
      if (!otherRealAttempts && item.participant.submission?.status === SubmissionStatus.LOCKED) {
        await tx.assignmentSubmission.updateMany({ where: { id: item.participant.submission.id, status: SubmissionStatus.LOCKED }, data: { status: SubmissionStatus.SUBMITTED, lockedAt: null } });
        await tx.assignmentParticipant.update({ where: { id: item.participantId }, data: { status: AssignmentParticipantStatus.INTERVIEW_AVAILABLE } });
      }
      await tx.auditLog.create({ data: { classroomId: item.participant.assignment.classroomId, action: "LEGACY_ATTEMPT_PLACEHOLDER_REPAIRED", targetType: "ATTEMPT", targetId: item.id } });
    });
  }
  console.log(JSON.stringify({ repaired: placeholders.length }));
}
await prisma.$disconnect();
