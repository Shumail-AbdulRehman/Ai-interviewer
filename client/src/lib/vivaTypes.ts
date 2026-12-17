import axios from "axios";
import type { VerdictKind } from "./designTokens.ts";

export type TopicVerdict = VerdictKind;
export type TopicKind = "core" | "extra";
export type PrepareState = "PREPARING" | "READY" | "FAILED";
export type PrepareStep = "READ_PDF" | "BUILD_GUIDE" | "MAKE_AUDIO" | "SCHEDULE" | "PUBLISH" | "DONE";

export type CreateAssignmentBody = {
  title: string;
  deadline: string;
};

export type PdfUploadResponse = { pages: number; ok: true };

export type AssignmentSummary = {
  id: string;
  title: string;
  classroomId: string;
  interviewFrom: string;
  interviewTo: string;
  topicCount: number;
  prepareStatus: PrepareState | null;
  done: number;
  total: number;
  missed: number;
  median: number | null;
  state: "preparing" | "scheduled" | "running" | "finished" | "failed";
};

export type TeacherAssignmentSummary = Omit<AssignmentSummary, "state"> & {
  state: AssignmentSummary["state"] | "open";
  deadline: string;
  deadlinePassed: boolean;
  participants: number;
  taken: number;
  inInterview: number;
  notTaken: number;
  belowFive: number;
  toCheck: number;
};

export type PrepareStatus = {
  classroomId?: string;
  studentCount?: number;
  status: PrepareState | null;
  step: PrepareStep | null;
  steps: {
    key: Exclude<PrepareStep, "DONE">;
    state: "done" | "active" | "todo";
    detail: string | null;
  }[];
  error: { code: string; message: string; reason?: string } | null;
};


export type TeacherHome = {
  attention: {
    kind: "missed_deadline" | "review" | "ready" | "prepare_failed" | "marking_failed";
    assignmentId: string;
    count: number;
    names: string[];
    text: string;
  }[];
  assignments: TeacherAssignmentSummary[];
};

export type StudentRow = {
  participantId: string;
  attemptId: string | null;
  markingAttemptId: string | null;
  name: string;
  roll: string | null;
  slotStartsAt: string | null;
  takenAt: string | null;
  retakeClosesAt: string | null;
  status: "marked" | "edited" | "in_interview" | "not_taken" | "missed_deadline" | "marking" | "marking_failed" | "retake_open";
  needsReview: boolean;
  topicVerdicts: TopicVerdict[];
  score: number | null;
};

export type ClassView = {
  header: TeacherAssignmentSummary;
  topics: {
    id: string;
    name: string;
    kind: TopicKind;
    understood: number;
    partly: number;
    notUnderstood: number;
    commonMistake: { text: string; count: number } | null;
  }[];
  distribution: number[];
  median: number | null;
  belowFive: number;
  interviewed: number;
  total: number;
  avgDurationSec: number | null;
  students: StudentRow[];
};

export type TopicGuideView = {
  pdfName: string;
  topics: {
    id: string;
    name: string;
    kind: TopicKind;
    source: { section: string; page: number };
    understandingPoints: { id: string; text: string }[];
    reasoningChecks: string[];
    wrongBeliefs: { id: string; text: string; wouldPredict: string }[];
    modelExplanation: string;
    openingQuestion: string;
    otherOpeners?: { text: string; english: string }[];
  }[];
};

/** The stored sound of one interview, in the order it was heard. */
export type InterviewRecording = {
  pieces: {
    id: string;
    speaker: "examiner" | "student";
    /** The transcript line it belongs to. Null for a short phrase such as "Take your time". */
    sequence: number | null;
    startMs: number;
    durationMs: number;
  }[];
  deletedOn: string | null;
};

export type StudentReport = {
  student: { name: string; roll: string | null };
  attempt: {
    id: string;
    assignmentId: string;
    /** This and the two below are missing while an older server is running. */
    participantId?: string;
    startedAt: string | null;
    durationSec: number | null;
    disconnections?: { count: number; offlineSec: number };
    connectionLost?: boolean;
    markingStatus: "marking" | "marking_failed" | "marked";
  };
  aiScore: number | null;
  teacherScore: number | null;
  teacherReason: string | null;
  scoreStatus: "SCORED" | "INCOMPLETE" | null;
  summary: string | null;
  needsReview: boolean;
  reviewReasons: string[];
  earlierAttempts: { attemptId: string; takenAt: string | null; score: number | null }[];
  topics: {
    id: string;
    name: string;
    kind: TopicKind;
    verdict: TopicVerdict;
    finding: string | null;
    steps: {
      kind: string;
      question: string | null;
      answer: string | null;
      highlights: { start: number; end: number; tone: "wrong" | "right" }[];
      broke: boolean;
      questionSequence?: number | null;
      answerSequence?: number | null;
      wrongStatements?: {
        start: number;
        end: number;
        why: string;
        correctIdea: string;
        exposedByQuestionSequence: number | null;
      }[];
      showsCorrection?: boolean;
    }[];
    whatsWrong: string | null;
    correctIdea: string | null;
    evidenceLine: string | null;
  }[];
  transcript: {
    sequence: number;
    speaker: "examiner" | "student";
    text: string;
    displayText: string | null;
    createdAt: string;
  }[];
};

export type SetScoreBody = { score: number; reason: string };

export type GiveRetakesBody = {
  participantIds: string[];
  closesAt: string;
  note?: string;
};

export type RetakesResponse = {
  granted: { participantId: string; closesAt: string }[];
  skipped: { participantId: string; reason: "in_interview" | "not_in_assignment" }[];
};

export type StudentInterviewCard = {
  assignment: { id: string; title: string; course: string; classroomId: string };
  slotStartsAt: string | null;
  opensAt: string | null;
  closesAt: string;
  isRetake: boolean;
  state: "preparing" | "open" | "in_progress" | "done" | "closed" | "retake_open";
  rejoinUntil?: string;
  estimatedDurationSec?: number;
  durationSec: number | null;
};

export type StudentInterviews = StudentInterviewCard[];
export type JoinInterviewResponse = { attemptId: string; ticket: string };

export type ApiError = {
  code: string;
  message: string;
  details: unknown;
};

export function buildCreateAssignmentBody({ title, deadline }: CreateAssignmentBody): CreateAssignmentBody {
  return { title: title.trim(), deadline };
}

export function toApiError(error: unknown): ApiError {
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return {
        code: error.code === "ERR_CANCELED" ? "CANCELLED" : "NETWORK",
        message: error.message,
        details: undefined,
      };
    }

    const payload: unknown = error.response.data;
    const fields = payload && typeof payload === "object"
      ? payload as Record<string, unknown>
      : {};
    const message = fields.message ?? fields.error;
    return {
      code: typeof fields.code === "string" ? fields.code : "REQUEST_FAILED",
      message: typeof message === "string" ? message : error.message,
      details: fields.details,
    };
  }

  return {
    code: "REQUEST_FAILED",
    message: error instanceof Error ? error.message : "Something went wrong.",
    details: undefined,
  };
}
