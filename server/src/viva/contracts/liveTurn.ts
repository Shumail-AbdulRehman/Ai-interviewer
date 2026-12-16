import { z } from "zod";

export const liveVerdictSchema = z.enum([
  "understood_with_reason", "stated_only", "partly", "wrong", "no_answer", "off_topic",
]);
export const liveMoveSchema = z.enum([
  "apply", "ask_why", "target_gap", "test_claim", "step_down", "redirect", "next_topic", "close",
]);
export const turnIntentSchema = z.enum([
  "answer", "dont_know", "skip_request", "repeat_request", "clarify_request", "think_time",
  "asks_examiner", "unclear",
]);

export const liveHeaderSchema = z.strictObject({
  verdict: liveVerdictSchema,
  move: liveMoveSchema,
  gap: z.string().max(120),
  intent: turnIntentSchema.default("answer"),
});

/** First part of an examiner reply: what the answer showed and what to do next. */
export const examinerDecisionSchema = z.object({
  intent: turnIntentSchema.default("answer"),
  verdict: liveVerdictSchema,
  move: liveMoveSchema,
  target: z.string().max(120).default(""),
  gap: z.string().default("").transform(gap => gap.slice(0, 120)),
});

export const liveControlFrameSchema = z.strictObject({
  type: z.enum(["control.repeat", "control.need_time"]),
});

export const liveExaminerActionSchema = z.enum([
  "easier", "reassure_next", "repeat", "rephrase", "grant_time", "decline_and_reask", "process_reply",
  "ask_again",
]);

export const MAX_LIVE_QUESTION_CHARS = 240;
export const liveQuestionSchema = z.string().max(MAX_LIVE_QUESTION_CHARS);

export type LiveVerdict = z.infer<typeof liveVerdictSchema>;
export type LiveMove = z.infer<typeof liveMoveSchema>;
export type TurnIntent = z.infer<typeof turnIntentSchema>;
// Allow consumers and test doubles to pass legacy headers before parsing.
export type LiveHeader = z.input<typeof liveHeaderSchema>;
export type ExaminerDecision = z.output<typeof examinerDecisionSchema>;
export type LiveControlFrame = z.infer<typeof liveControlFrameSchema>;
export type LiveExaminerAction = z.infer<typeof liveExaminerActionSchema>;
export type LiveQuestion = z.infer<typeof liveQuestionSchema>;

export const LIVE_MOVE_LABELS: Readonly<Record<LiveMove, string>> = {
  apply: "Applied it",
  ask_why: "Asked why",
  target_gap: "Dug deeper",
  test_claim: "Tested the claim",
  step_down: "Simpler question",
  redirect: "Brought back",
  next_topic: "Next topic",
  close: "Closed interview",
};
