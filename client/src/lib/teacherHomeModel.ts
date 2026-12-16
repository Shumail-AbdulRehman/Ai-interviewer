import type { StudentRow, TeacherHome } from "./vivaTypes.ts";

export function teacherHomePollInterval(home: TeacherHome | undefined) {
  return home?.assignments.some(({ state }) => state === "preparing" || state === "running" || state === "open") ? 30_000 : false;
}

export function missedParticipantIds(students: readonly StudentRow[]) {
  return students.filter(({ status }) => status === "missed_deadline").map(({ participantId }) => participantId);
}

export function firstFlaggedAttemptId(students: readonly StudentRow[]) {
  // Home orders flagged students by participant ID. Class view orders by score and name.
  return students
    .filter(({ needsReview, attemptId }) => needsReview && attemptId !== null)
    .sort((a, b) => a.participantId.localeCompare(b.participantId))[0]?.attemptId ?? null;
}

export function failedMarkingAttemptIds(students: readonly StudentRow[]) {
  return students.flatMap(({ status, markingAttemptId }) => status === "marking_failed" && markingAttemptId ? [markingAttemptId] : []);
}
