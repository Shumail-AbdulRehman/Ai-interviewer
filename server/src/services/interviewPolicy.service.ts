/** dueAt limits activation, never the lifetime of an already activated interview. */
export const FINALIZATION_GRACE_MS = 30_000;
export const RESUME_WINDOW_MS = 120_000;

export function startWindowClosesAt(assignment: { dueAt: Date }, grant: { type: string; closesAt: Date }): Date {
  return grant.type === "RETAKE" ? grant.closesAt : new Date(Math.min(assignment.dueAt.getTime(), grant.closesAt.getTime()));
}

export function isStartWindowOpen(assignment: { dueAt: Date }, grant: { type: string; opensAt: Date; closesAt: Date; revokedAt?: Date | null }, now: Date): boolean {
  return !grant.revokedAt && grant.opensAt <= now && now < startWindowClosesAt(assignment, grant);
}

export function finalizationDeadline(finishBy: Date): Date {
  return new Date(finishBy.getTime() + FINALIZATION_GRACE_MS);
}

export function resumeDeadline(finishBy: Date, now = new Date()): Date {
  return new Date(Math.min(now.getTime() + RESUME_WINDOW_MS, finalizationDeadline(finishBy).getTime()));
}
