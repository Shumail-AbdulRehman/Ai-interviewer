import { z } from "zod";

const text = z.string().trim().min(1);

/** How many extra first questions each topic gets, so that students do not all hear the same one. */
export const OTHER_OPENERS = 2;

const generatedPointSchema = z.strictObject({ id: text, text, followUp: text, followUpEnglish: text });
const generatedTopicSchema = z.strictObject({
  id: text,
  name: text,
  kind: z.enum(["core", "extra"]),
  source: z.strictObject({ section: text, page: z.int().positive() }),
  understandingPoints: z.array(generatedPointSchema).min(2).max(4),
  reasoningChecks: z.array(text),
  wrongBeliefs: z.array(z.strictObject({ id: text, text, wouldPredict: text })),
  probeIdeas: z.array(z.strictObject({
    kind: z.enum(["ask_why", "apply_case", "predict_outcome", "counterexample", "compare", "step_down"]),
    text,
  })),
  modelExplanation: text,
  openingQuestion: text,
  easierQuestion: text,
  openerEnglish: text,
  easierQuestionEnglish: text,
  otherOpeners: z.array(z.strictObject({ text, english: text })).length(OTHER_OPENERS),
});

export const topicSchema = generatedTopicSchema.partial({
  easierQuestion: true,
  openerEnglish: true,
  easierQuestionEnglish: true,
}).extend({
  // Other first questions that failed their checks are left out, and older guides have none.
  otherOpeners: generatedTopicSchema.shape.otherOpeners.element.array().max(OTHER_OPENERS).optional(),
  // Guides saved before prepared follow-ups existed, and points whose follow-up failed its checks, have none.
  understandingPoints: z.array(generatedPointSchema.partial({ followUp: true, followUpEnglish: true })).min(2).max(4),
});

export const topicGuideSchema = z.strictObject({
  topics: z.array(topicSchema).min(3).max(7),
}).superRefine(({ topics }, ctx) => {
  if (topics.filter(topic => topic.kind === "core").length > 5) {
    ctx.addIssue({ code: "custom", path: ["topics"], message: "A topic guide can have at most 5 core topics." });
  }

  const seenIds = new Set<string>();
  function checkId(id: string, path: (string | number)[]) {
    if (seenIds.has(id)) {
      ctx.addIssue({ code: "custom", path, message: "Topic, point, and belief IDs must be unique across the guide." });
    }
    seenIds.add(id);
  }

  topics.forEach((topic, topicIndex) => {
    const path = ["topics", topicIndex];
    checkId(topic.id, [...path, "id"]);
    topic.understandingPoints.forEach((point, index) => {
      checkId(point.id, [...path, "understandingPoints", index, "id"]);
    });
    topic.wrongBeliefs.forEach((belief, index) => {
      checkId(belief.id, [...path, "wrongBeliefs", index, "id"]);
    });
  });
});

export const generatedTopicGuideSchema = topicGuideSchema.safeExtend({
  topics: z.array(generatedTopicSchema).min(3).max(7),
});

export type UnderstandingPoint = Topic["understandingPoints"][number];
export type Topic = z.infer<typeof topicSchema>;
export type TopicGuide = z.infer<typeof topicGuideSchema>;
