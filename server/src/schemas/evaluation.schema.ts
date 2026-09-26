import { z } from "zod";

export const evaluationResultSchema = z.object({
  overallLevel: z.enum(["DEMONSTRATED", "PARTIAL", "INSUFFICIENT_EVIDENCE"]),
  confidence: z.enum(["HIGH", "MEDIUM", "LOW"]),
  dimensions: z.array(z.object({
    objectiveId: z.string().min(1).max(80),
    level: z.enum(["DEMONSTRATED", "PARTIAL", "INSUFFICIENT_EVIDENCE"]),
    evidenceSequences: z.array(z.number().int().positive()).max(20),
    noEvidenceReason: z.string().max(600).optional(),
    summary: z.string().min(1).max(1200),
  })).max(20),
  strengths: z.array(z.string().max(600)).max(10),
  missingConcepts: z.array(z.string().max(600)).max(15),
  misconceptions: z.array(z.string().max(600)).max(15),
  manualReviewFlags: z.array(z.string().max(600)).max(10),
});

export type EvaluationResult = z.infer<typeof evaluationResultSchema>;
