import { z } from "zod";

const text = z.string().trim().min(1);
const sequence = z.int().positive();

/** What the marking model can say about a point. */
export const modelPointStatusSchema = z.enum(["shown_with_reasoning", "stated_only", "not_shown", "contradicted"]);
/** The server adds `not_asked` for points the interview never reached, so the student loses nothing for them. */
export const pointStatusSchema = z.enum([...modelPointStatusSchema.options, "not_asked"]);
export const evidenceQuoteSchema = z.strictObject({ answerSequence: sequence, text });

export const markedPointSchema = z.strictObject({
  pointId: text,
  status: pointStatusSchema,
  correctedLater: z.boolean(),
  evidence: z.array(evidenceQuoteSchema),
});

export const wrongStatementSchema = z.strictObject({
  answerSequence: sequence,
  quote: text,
  matchesPointId: text.nullable(),
  matchesWrongBeliefId: text.nullable(),
  why: text,
  correctIdea: text,
  exposedByQuestionSequence: sequence.nullable(),
}).refine(
  statement => (statement.matchesPointId === null) !== (statement.matchesWrongBeliefId === null),
  { message: "A wrong statement must reference either one point or one wrong belief." },
);

export const markedTopicSchema = z.strictObject({
  topicId: text,
  points: z.array(markedPointSchema),
  wrongStatements: z.array(wrongStatementSchema),
  finding: text,
  confidence: z.enum(["high", "medium", "low"]),
});

export const markingResultSchema = z.strictObject({
  schemaVersion: z.literal(4),
  summary: text,
  topics: z.array(markedTopicSchema),
});

/** The shape the marking model has to return. */
export const modelMarkingResultSchema = markingResultSchema.extend({
  topics: z.array(markedTopicSchema.extend({ points: z.array(markedPointSchema.extend({ status: modelPointStatusSchema })) })),
});

export type PointStatus = z.infer<typeof pointStatusSchema>;
export type EvidenceQuote = z.infer<typeof evidenceQuoteSchema>;
export type MarkedPoint = z.infer<typeof markedPointSchema>;
export type WrongStatement = z.infer<typeof wrongStatementSchema>;
export type MarkedTopic = z.infer<typeof markedTopicSchema>;
export type MarkingResult = z.infer<typeof markingResultSchema>;
