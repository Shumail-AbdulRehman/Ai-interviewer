/** Display only: the backend independently authorizes reservation and activation. */
export function currentStudentStatus(item: { status: string; effectiveStartDeadline?: string | null; assignment: { dueAt: string } }, now = Date.now()): string {
  if (["INTERVIEW_AVAILABLE", "RETAKE_AVAILABLE"].includes(item.status)) {
    const deadline = Date.parse(item.effectiveStartDeadline || item.assignment.dueAt);
    if (Number.isFinite(deadline) && now >= deadline) return "MISSED";
  }
  return item.status;
}

/** A reservation deadline stops applying once the server has activated the interview. */
export function reservationHasExpired(attempt: { status: string; reservationExpiresAt: string | null; finishBy: string | null }, activeFinishBy: string | null, now = Date.now()): boolean {
  return !attempt.finishBy && !activeFinishBy && attempt.status === "CREATED" && !!attempt.reservationExpiresAt && Date.parse(attempt.reservationExpiresAt) <= now;
}
