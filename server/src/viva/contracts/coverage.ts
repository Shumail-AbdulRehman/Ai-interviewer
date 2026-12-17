import { z } from "zod";

/** What the student has shown for one understanding point so far. Live guidance only: marking reads the transcript. */
export const coverageStatusSchema = z.enum(["none", "partly", "met", "contradicted"]);
export type CoverageStatus = z.infer<typeof coverageStatusSchema>;

const NOTE_CHARS = 120;

export type PointCoverage = {
  readonly status: CoverageStatus;
  /** A short note in the student's own words. */
  readonly note: string;
  /** Questions aimed at this point. */
  readonly asked: number;
};
export type TopicCoverage = Readonly<Record<string, PointCoverage>>;

const pointUpdateSchema = z.object({
  id: z.string().min(1),
  status: coverageStatusSchema,
  note: z.string().optional().catch(undefined).transform(note => note?.trim().slice(0, NOTE_CHARS) || undefined),
});
export type PointUpdate = { id: string; status: CoverageStatus; note?: string };

/** Read the model's point updates. Returns null when the value is not a list of updates; unknown points are dropped. */
export function readPointUpdates(value: unknown, pointIds: Iterable<string>): PointUpdate[] | null {
  const parsed = z.array(pointUpdateSchema).safeParse(value);
  if (!parsed.success) return null;
  const known = new Set(pointIds);
  const updates = new Map<string, PointUpdate>();
  for (const { id, status, note } of parsed.data) {
    if (known.has(id)) updates.set(id, { id, status, ...(note && { note }) });
  }
  return [...updates.values()];
}

export const questionSourceSchema = z.enum(["opener", "live", "prepared", "easier", "repeat"]);
export type QuestionSource = z.infer<typeof questionSourceSchema>;

/** How far a question was made easier to understand: easier words, then an example, then its first small part. */
export const simplerStepSchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export type SimplerStep = z.infer<typeof simplerStepSchema>;

/** Stored in an examiner question's `timing` JSON. */
export type QuestionDetails = {
  targetPointId?: string;
  source: QuestionSource;
  revisit?: true;
  simplified?: SimplerStep;
};

export const answerEndingSchema = z.enum(["finished", "unsure", "unfinished", "maximum", "silence", "control", "manual"]);
export type AnswerEnding = z.infer<typeof answerEndingSchema>;

export const topicEndReasonSchema = z.enum(["covered", "plateau", "stuck", "limit", "time", "fault"]);
export type TopicEndReason = z.infer<typeof topicEndReasonSchema>;

export const replyFailureSchema = z.enum([
  "timeout", "provider", "decision", "question", "hint", "updates", "cancelled",
]);
export type ReplyFailure = z.infer<typeof replyFailureSchema>;

/** Stored in a student answer's `timing` JSON beside the playback measurements. */
export type AnswerDetails = {
  endedBy?: AnswerEnding;
  waitMs?: number;
  pointUpdates?: PointUpdate[];
  gap?: string;
  replyFailure?: ReplyFailure;
  topicEnd?: TopicEndReason;
  /** The interview had been given more time by then. */
  extended?: true;
};

const optional = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined);
const questionDetailsSchema = z.object({
  targetPointId: optional(z.string().min(1)),
  source: optional(questionSourceSchema),
  revisit: optional(z.literal(true)),
  simplified: optional(simplerStepSchema),
});
const answerDetailsSchema = z.object({
  endedBy: optional(answerEndingSchema),
  waitMs: optional(z.number().nonnegative()),
  pointUpdates: optional(z.array(pointUpdateSchema)),
  gap: optional(z.string()),
  replyFailure: optional(replyFailureSchema),
  topicEnd: optional(topicEndReasonSchema),
  extended: optional(z.literal(true)),
});

// Interviews stored before these details existed have null or unrelated timing values.
export function readQuestionDetails(timing: unknown): Partial<QuestionDetails> {
  return questionDetailsSchema.safeParse(timing).data ?? {};
}

export function readAnswerDetails(timing: unknown): AnswerDetails {
  return (answerDetailsSchema.safeParse(timing).data ?? {}) as AnswerDetails;
}
