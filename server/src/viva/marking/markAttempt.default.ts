import { markAttempt as createMarker, type MarkAttemptInput } from "./markAttempt.js";

export async function markAttempt(input: MarkAttemptInput) {
  const { prisma } = await import("../../lib/prisma.js");
  const { openai } = await import("../../lib/openai.js");
  const model = process.env.VIVA_MARKING_MODEL?.trim()
    || process.env.OPENAI_EVALUATION_MODEL?.trim()
    || process.env.OPENAI_INTERVIEW_MODEL?.trim()
    || "gpt-5.6-luna";
  return createMarker({ db: prisma, ai: openai, model, now: () => new Date() })(input);
}
