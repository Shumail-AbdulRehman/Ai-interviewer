import type { Prisma } from "../../generated/prisma/client.js";
import type { JoinInterviewResponse } from "../contracts/dto.js";
import {
  studentInterviewAccess, studentInterviewSelect, studentInterviewWhere, studentWithoutGrantState,
  type StudentInterviewRow,
} from "./studentInterviews.js";

export class StudentJoinError extends Error {
  constructor(public code: string, message: string, public httpStatus = 409) {
    super(message);
  }
}

type StudentJoinDeps = {
  db: {
    assignmentParticipant: {
      findFirst(args: { where: Prisma.AssignmentParticipantWhereInput; select: typeof studentInterviewSelect }):
        Promise<StudentInterviewRow | null>;
    };
  };
  now(): Date;
  reserveAssignmentAttempt(assignmentId: string, studentId: string, now: Date):
    Promise<{ attemptId: string; ticket: string | null }>;
  issueInterviewTicket(attemptId: string, studentId: string, purpose: "RESUME", expectedEpoch: number): Promise<string>;
};

function slotChanged() {
  return new StudentJoinError("SLOT_CHANGED", "Your interview window changed. Refresh and try again.");
}

function rejectOutsideWindow(window: "preparing" | "closed" | "open" | undefined) {
  if (window === "preparing") throw new StudentJoinError("NOT_OPEN_YET", "Your interview window is not open yet.");
  if (window === "closed") throw new StudentJoinError("WINDOW_CLOSED", "Your interview window has closed.");
}

export function createJoinInterview({ db, now, reserveAssignmentAttempt, issueInterviewTicket }: StudentJoinDeps) {
  return async ({ assignmentId, studentId }: { assignmentId: string; studentId: string }): Promise<JoinInterviewResponse> => {
    const query = { where: { ...studentInterviewWhere(studentId), assignmentId }, select: studentInterviewSelect };
    const row = await db.assignmentParticipant.findFirst(query);
    const currentTime = now();
    const access = row && studentInterviewAccess(row, currentTime);
    if (!row || !access) {
      rejectOutsideWindow(row ? studentWithoutGrantState(row, currentTime) : undefined);
      throw new StudentJoinError("NOT_FOUND", "Interview not found.", 404);
    }
    const { grant, resumable, completed, unfinished, available, window } = access;
    if (completed) throw new StudentJoinError("ALREADY_DONE", "You already finished this interview.");

    if (!resumable) {
      rejectOutsideWindow(window);
      if (row.assignment.status !== "PUBLISHED") {
        throw new StudentJoinError("ASSIGNMENT_CLOSED", "This assignment is not open for interviews.");
      }
      if (unfinished?.status === "IN_PROGRESS") {
        throw new StudentJoinError("RESUME_EXPIRED", "This interview can no longer be resumed.");
      }
      if (!available) {
        const message = unfinished ? "This interview is finishing." : "No interview attempt is available for this window.";
        throw new StudentJoinError("INTERVIEW_UNAVAILABLE", message);
      }
    }

    const { attemptId, ticket } = resumable
      ? {
        attemptId: resumable.attempt.id,
        ticket: await issueInterviewTicket(resumable.attempt.id, studentId, "RESUME", resumable.attempt.socketEpoch),
      }
      : await reserveAssignmentAttempt(assignmentId, studentId, currentTime);
    if (!ticket) throw new StudentJoinError("INTERVIEW_UNAVAILABLE", "This interview is finishing.");

    // A retake or revocation can race ticket issuance. Only return a ticket for the current grant.
    const updated = await db.assignmentParticipant.findFirst(query);
    const currentAccess = updated && studentInterviewAccess(updated, currentTime);
    if (currentAccess?.grant.id !== grant.id || !currentAccess.grant.attempts.some(attempt => attempt.id === attemptId)) {
      throw slotChanged();
    }
    if (currentAccess.completed) {
      throw new StudentJoinError("ALREADY_DONE", "You already finished this interview.");
    }
    return { attemptId, ticket };
  };
}

export type JoinInterview = ReturnType<typeof createJoinInterview>;
