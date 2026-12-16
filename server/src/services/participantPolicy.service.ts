import { AssignmentParticipantStatus, AssignmentStatus, InterviewAttemptStatus } from "../generated/prisma/enums.js";
import { isStartWindowOpen, startWindowClosesAt } from "./interviewPolicy.service.js";

type Attempt = { status: InterviewAttemptStatus; reservationExpiresAt?: Date | null; slotConsumedAt?: Date | null; slotRefundedAt?: Date | null };
type Grant = { type: "ORIGINAL" | "RETAKE"; opensAt: Date; closesAt: Date; revokedAt: Date | null; maxAttempts: number; attempts: Attempt[] };
type Facts = { assignment: { opensAt: Date; dueAt: Date; status: AssignmentStatus }; grants?: Grant[]; attempts?: Attempt[] };
export function remainingGrantAttempts(grant: Grant, now = new Date()) {
  return grant.maxAttempts - grant.attempts.filter(attempt => Boolean(attempt.slotConsumedAt && !attempt.slotRefundedAt) || (attempt.status === "CREATED" && Boolean(attempt.reservationExpiresAt && attempt.reservationExpiresAt > now))).length;
}
export function deriveParticipantStatus(facts: Facts, now = new Date()): AssignmentParticipantStatus {
  const attempts = facts.attempts ?? [];
  if (attempts.some(item => item.status === "IN_PROGRESS" || item.status === "COMPLETING" || (item.status === "CREATED" && Boolean(item.reservationExpiresAt && item.reservationExpiresAt > now)))) return AssignmentParticipantStatus.IN_PROGRESS;
  const available = (facts.grants ?? []).filter(grant => !grant.revokedAt && remainingGrantAttempts(grant, now) > 0);
  if (facts.assignment.status === AssignmentStatus.PUBLISHED) {
    if (available.some(grant => grant.type === "RETAKE" && isStartWindowOpen(facts.assignment, grant, now))) return AssignmentParticipantStatus.RETAKE_AVAILABLE;
    if (available.some(grant => isStartWindowOpen(facts.assignment, grant, now))) return AssignmentParticipantStatus.INTERVIEW_AVAILABLE;
  }
  if (attempts.some(item => item.status === "COMPLETED")) return AssignmentParticipantStatus.COMPLETED;
  if (facts.assignment.status === AssignmentStatus.PUBLISHED && available.some(grant => grant.opensAt > now && grant.closesAt > grant.opensAt && (grant.type === "RETAKE" || grant.opensAt < facts.assignment.dueAt))) return AssignmentParticipantStatus.UPCOMING;
  return AssignmentParticipantStatus.MISSED;
}

export function effectiveStartDeadline(facts: Facts, now = new Date()): Date | null {
  if (facts.assignment.status !== "PUBLISHED") return null;
  const grant = (facts.grants ?? []).filter(item => remainingGrantAttempts(item, now) > 0 && isStartWindowOpen(facts.assignment, item, now)).sort((a, b) => Number(b.type === "RETAKE") - Number(a.type === "RETAKE"))[0];
  return grant ? startWindowClosesAt(facts.assignment, grant) : null;
}
