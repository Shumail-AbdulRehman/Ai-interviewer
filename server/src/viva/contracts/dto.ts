import { z } from "zod";

const id = z.string().min(1);
const count = z.int().nonnegative();
const date = z.iso.date();
const dateTime = z.iso.datetime({ offset: true });
const score = z.number().min(0).max(10).multipleOf(0.1);
const prepareState = z.enum(["PREPARING", "READY", "FAILED"]);
const prepareStep = z.enum(["READ_PDF", "BUILD_GUIDE", "MAKE_AUDIO", "SCHEDULE", "PUBLISH", "DONE"]);
const topicKind = z.enum(["core", "extra"]);
const topicVerdict = z.enum(["understood", "partly", "not", "not_asked"]);

export const createAssignmentBodySchema = z.strictObject({
  title: z.string().trim().min(1),
  deadline: dateTime.optional(),
  interviewTo: z.unknown().optional(),
  interviewFrom: z.unknown().optional(),
  dailyStart: z.unknown().optional(),
  dailyEnd: z.unknown().optional(),
  studentIds: z.unknown().optional(),
}).transform(({ title, deadline, interviewTo }, ctx) => {
  if (deadline !== undefined) return { title, deadline };
  const lastDay = date.safeParse(interviewTo);
  if (!lastDay.success) {
    ctx.addIssue({ code: "custom", path: ["deadline"], message: "Provide a deadline with a date, time and timezone." });
    return z.NEVER;
  }
  // Date-only clients used the following UTC midnight as the assignment cutoff.
  const cutoff = new Date(lastDay.data);
  cutoff.setUTCDate(cutoff.getUTCDate() + 1);
  return { title, deadline: cutoff.toISOString() };
});

export const notEnoughTimeDetailsSchema = z.strictObject({ needed: count, available: count });
export const pdfUploadResponseSchema = z.strictObject({ pages: z.int().positive(), ok: z.literal(true) });

export const assignmentSummarySchema = z.strictObject({
  id,
  title: z.string(),
  classroomId: id,
  interviewFrom: date,
  interviewTo: date,
  topicCount: count,
  prepareStatus: prepareState.nullable(),
  done: count,
  total: count,
  missed: count,
  median: score.nullable(),
  state: z.enum(["preparing", "scheduled", "running", "finished", "failed"]),
});

const teacherAssignmentSummarySchema = assignmentSummarySchema.extend({
  state: assignmentSummarySchema.shape.state.or(z.literal("open")),
  deadline: dateTime,
  deadlinePassed: z.boolean(),
  participants: count,
  taken: count,
  inInterview: count,
  notTaken: count,
  belowFive: count,
  toCheck: count,
});

export const prepareStatusSchema = z.strictObject({
  classroomId: id.optional(),
  studentCount: count.optional(),
  status: prepareState.nullable(),
  step: prepareStep.nullable(),
  steps: z.array(z.strictObject({
    key: prepareStep.exclude(["DONE"]),
    state: z.enum(["done", "active", "todo"]),
    detail: z.string().nullable(),
  })),
  error: z.strictObject({ code: z.string(), message: z.string(), reason: z.string().max(180).optional() }).nullable(),
});

export const teacherHomeQuerySchema = z.strictObject({ classroomId: id });
export const teacherHomeSchema = z.strictObject({
  attention: z.array(z.strictObject({
    kind: z.enum(["missed_deadline", "review", "ready", "prepare_failed", "marking_failed"]),
    assignmentId: id,
    count,
    names: z.array(z.string()),
    text: z.string(),
  })),
  assignments: z.array(teacherAssignmentSummarySchema),
});

export const studentRowSchema = z.strictObject({
  participantId: id,
  attemptId: id.nullable(),
  markingAttemptId: id.nullable(),
  name: z.string(),
  roll: z.string().nullable(),
  slotStartsAt: dateTime.nullable(),
  takenAt: dateTime.nullable(),
  retakeClosesAt: dateTime.nullable(),
  status: z.enum(["marked", "edited", "in_interview", "not_taken", "missed_deadline", "marking", "marking_failed", "retake_open"]),
  needsReview: z.boolean(),
  topicVerdicts: z.array(topicVerdict),
  score: score.nullable(),
});

export const classViewSchema = z.strictObject({
  header: teacherAssignmentSummarySchema,
  topics: z.array(z.strictObject({
    id,
    name: z.string(),
    kind: topicKind,
    understood: count,
    partly: count,
    notUnderstood: count,
    commonMistake: z.strictObject({ text: z.string(), count }).nullable(),
  })),
  distribution: z.array(count).length(11),
  median: score.nullable(),
  belowFive: count,
  interviewed: count,
  total: count,
  avgDurationSec: z.number().nonnegative().nullable(),
  students: z.array(studentRowSchema),
});

// This HTTP projection omits probe ideas. Contracts have no imports beyond Zod.
export const topicGuideViewSchema = z.strictObject({
  pdfName: z.string(),
  topics: z.array(z.strictObject({
    id,
    name: z.string(),
    kind: topicKind,
    source: z.strictObject({ section: z.string(), page: z.int().positive() }),
    understandingPoints: z.array(z.strictObject({ id, text: z.string() })).min(2).max(4),
    reasoningChecks: z.array(z.string()),
    wrongBeliefs: z.array(z.strictObject({ id, text: z.string(), wouldPredict: z.string() })),
    modelExplanation: z.string(),
    openingQuestion: z.string(),
    otherOpeners: z.array(z.strictObject({ text: z.string(), english: z.string() })).optional(),
  })).min(3).max(7),
});

const quoteOffsets = {
  start: count,
  end: z.int().positive(),
};

const highlight = z.strictObject({
  ...quoteOffsets,
  tone: z.enum(["wrong", "right"]),
}).refine(span => span.start < span.end, { path: ["end"], message: "A highlight must have a positive length." });

const wrongStatementEvidence = z.strictObject({
  ...quoteOffsets,
  why: z.string(),
  correctIdea: z.string(),
  exposedByQuestionSequence: z.int().positive().nullable(),
}).refine(span => span.start < span.end, { path: ["end"], message: "Evidence must have a positive length." });

export const studentReportSchema = z.strictObject({
  student: z.strictObject({ name: z.string(), roll: z.string().nullable() }),
  attempt: z.strictObject({
    id,
    assignmentId: id,
    participantId: id,
    startedAt: dateTime.nullable(),
    /** Without the time the student was offline. */
    durationSec: count.nullable(),
    disconnections: z.strictObject({ count, offlineSec: count }),
    /** The interview ended because the student could not come back in time. */
    connectionLost: z.boolean(),
    markingStatus: z.enum(["marking", "marking_failed", "marked"]),
  }),
  aiScore: score.nullable(),
  teacherScore: score.nullable(),
  teacherReason: z.string().nullable(),
  scoreStatus: z.enum(["SCORED", "INCOMPLETE"]).nullable(),
  summary: z.string().nullable(),
  needsReview: z.boolean(),
  reviewReasons: z.array(z.string()),
  earlierAttempts: z.array(z.strictObject({ attemptId: id, takenAt: dateTime.nullable(), score: score.nullable() })),
  topics: z.array(z.strictObject({
    id,
    name: z.string(),
    kind: topicKind,
    verdict: topicVerdict,
    finding: z.string().nullable(),
    steps: z.array(z.strictObject({
      kind: z.string(),
      question: z.string().nullable(),
      answer: z.string().nullable(),
      highlights: z.array(highlight),
      broke: z.boolean(),
      questionSequence: z.int().positive().nullable().optional(),
      answerSequence: z.int().positive().nullable().optional(),
      wrongStatements: z.array(wrongStatementEvidence).optional(),
      showsCorrection: z.boolean().optional(),
    })),
    whatsWrong: z.string().nullable(),
    correctIdea: z.string().nullable(),
    evidenceLine: z.string().nullable(),
  })),
  transcript: z.array(z.strictObject({
    sequence: z.int().positive(),
    speaker: z.enum(["examiner", "student"]),
    text: z.string(),
    displayText: z.string().nullable(),
    createdAt: dateTime,
  })),
});

/** The stored sound of one interview, in the order it was heard. */
export const interviewRecordingSchema = z.strictObject({
  pieces: z.array(z.strictObject({
    id: z.string(),
    speaker: z.enum(["examiner", "student"]),
    /** The transcript line it belongs to. Null for a short phrase such as "Take your time". */
    sequence: z.int().positive().nullable(),
    startMs: z.int().nonnegative(),
    durationMs: z.int().nonnegative(),
  })),
  deletedOn: dateTime.nullable(),
});
export type InterviewRecordingView = z.infer<typeof interviewRecordingSchema>;

export const setScoreBodySchema = z.strictObject({
  score: z.number().min(0).max(10).multipleOf(0.5),
  reason: z.string().trim().min(3).max(500),
});

export const newSlotResponseSchema = z.strictObject({
  slotStartsAt: dateTime,
  opensAt: dateTime,
  closesAt: dateTime,
});

export const studentInterviewCardSchema = newSlotResponseSchema.extend({
  assignment: z.strictObject({ id, title: z.string(), course: z.string(), classroomId: id }),
  slotStartsAt: dateTime.nullable(),
  opensAt: dateTime.nullable(),
  isRetake: z.boolean(),
  state: z.enum(["preparing", "open", "in_progress", "done", "closed", "retake_open"]),
  rejoinUntil: dateTime.optional(),
  estimatedDurationSec: z.int().positive().optional(),
  durationSec: count.nullable(),
});

export const studentInterviewsSchema = z.array(studentInterviewCardSchema);
export const joinInterviewResponseSchema = z.strictObject({ attemptId: id, ticket: id });

export type CreateAssignmentBody = z.infer<typeof createAssignmentBodySchema>;
export type NotEnoughTimeDetails = z.infer<typeof notEnoughTimeDetailsSchema>;
export type PdfUploadResponse = z.infer<typeof pdfUploadResponseSchema>;
export type AssignmentSummary = z.infer<typeof assignmentSummarySchema>;
export type PrepareStatus = z.infer<typeof prepareStatusSchema>;
export type TeacherHomeQuery = z.infer<typeof teacherHomeQuerySchema>;
export type TeacherHome = z.infer<typeof teacherHomeSchema>;
export type StudentRow = z.infer<typeof studentRowSchema>;
export type ClassView = z.infer<typeof classViewSchema>;
export type TopicGuideView = z.infer<typeof topicGuideViewSchema>;
export type StudentReport = z.infer<typeof studentReportSchema>;
export type SetScoreBody = z.infer<typeof setScoreBodySchema>;
export type NewSlotResponse = z.infer<typeof newSlotResponseSchema>;
export type StudentInterviewCard = z.infer<typeof studentInterviewCardSchema>;
export type StudentInterviews = z.infer<typeof studentInterviewsSchema>;
export type JoinInterviewResponse = z.infer<typeof joinInterviewResponseSchema>;
