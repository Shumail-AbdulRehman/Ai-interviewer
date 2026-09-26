export type InterviewErrorAction = "NOTICE" | "PROCESSING" | "FINALIZING" | "RECONNECT";

export function interviewErrorAction(code: unknown): InterviewErrorAction {
  if (code === "EMPTY_AUDIO" || code === "EMPTY_TRANSCRIPT" || code === "TIME_LIMIT") return "NOTICE";
  if (code === "AUDIO_LIMIT" || code === "ANSWER_LIMIT") return "PROCESSING";
  if (code === "FINALIZING" || code === "COMPLETION_PENDING") return "FINALIZING";
  return "RECONNECT";
}
