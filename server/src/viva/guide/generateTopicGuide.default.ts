import { generateTopicGuide as createTopicGuideGenerator, type TopicGuideInput } from "./generateTopicGuide.js";

// Writing a whole guide can take over a minute, which is longer than the limit for the live calls.
const GUIDE_TIMEOUT_MS = 180_000;

export async function generateTopicGuide(input: TopicGuideInput) {
  const { openai } = await import("../../lib/openai.js");
  const model = process.env.VIVA_GUIDE_MODEL?.trim()
    || process.env.OPENAI_INTERVIEW_MODEL?.trim()
    || "gpt-5.6-luna";
  return createTopicGuideGenerator({ ai: openai.withOptions({ timeout: GUIDE_TIMEOUT_MS }), model })(input);
}
