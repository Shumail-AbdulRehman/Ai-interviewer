import { z } from "zod";

export const VIVA_PREPARE_QUEUE = "viva.prepare-assignment";
export const VIVA_MARK_QUEUE = "viva.mark-attempt";
export const VIVA_MARK_EVENT = "VIVA_MARK_ATTEMPT";

export const prepareAssignmentPayloadSchema = z.strictObject({ assignmentId: z.string().trim().min(1) });
export const markAttemptPayloadSchema = z.strictObject({
  attemptId: z.string().trim().min(1),
  generation: z.int().positive(),
});

export type PrepareAssignmentPayload = z.infer<typeof prepareAssignmentPayloadSchema>;
export type MarkAttemptPayload = z.infer<typeof markAttemptPayloadSchema>;
