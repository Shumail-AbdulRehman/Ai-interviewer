import { AssignmentParticipantStatus, AssignmentStatus, InterviewAttemptStatus, SubmissionStatus } from "../generated/prisma/enums.js";

type Facts = {
  assignment: { opensAt: Date; dueAt: Date; status: AssignmentStatus };
  submission?: { status: SubmissionStatus } | null;
  grants?: Array<{ type: "ORIGINAL" | "RETAKE"; opensAt: Date; closesAt: Date; revokedAt: Date | null }>;
  attempts?: Array<{ status: InterviewAttemptStatus }>;
};

export function deriveParticipantStatus(facts: Facts, now = new Date()): AssignmentParticipantStatus {
  const attempts = facts.attempts ?? [];
  if (attempts.some(item => item.status === InterviewAttemptStatus.IN_PROGRESS || item.status === InterviewAttemptStatus.CREATED || item.status === InterviewAttemptStatus.COMPLETING)) {
    return AssignmentParticipantStatus.IN_PROGRESS;
  }
  const grants = facts.grants ?? [];
  const openRetake = grants.some(item => item.type === "RETAKE" && !item.revokedAt && item.opensAt <= now && now < item.closesAt);
  if (openRetake) return AssignmentParticipantStatus.RETAKE_AVAILABLE;
  if (attempts.some(item => item.status === InterviewAttemptStatus.COMPLETED)) return AssignmentParticipantStatus.COMPLETED;
  const upcomingRetake = grants.some(item => item.type === "RETAKE" && !item.revokedAt && item.opensAt > now);
  if (upcomingRetake) return AssignmentParticipantStatus.UPCOMING;
  if (facts.assignment.status !== AssignmentStatus.PUBLISHED) return AssignmentParticipantStatus.MISSED;
  if (now < facts.assignment.opensAt) return AssignmentParticipantStatus.UPCOMING;
  if (now >= facts.assignment.dueAt) return AssignmentParticipantStatus.MISSED;
  if (!facts.submission || facts.submission.status === SubmissionStatus.DRAFT) return AssignmentParticipantStatus.SUBMISSION_REQUIRED;
  return AssignmentParticipantStatus.INTERVIEW_AVAILABLE;
}
