import { generateTopicGuide as createTopicGuideGenerator, type TopicGuideInput } from "./generateTopicGuide.js";

export async function generateTopicGuide(input: TopicGuideInput) {
  const { openai } = await import("../../lib/openai.js");
  const model = process.env.VIVA_GUIDE_MODEL?.trim()
    || process.env.OPENAI_INTERVIEW_MODEL?.trim()
    || "gpt-5.6-luna";
  return createTopicGuideGenerator({ ai: openai, model })(input);
}
