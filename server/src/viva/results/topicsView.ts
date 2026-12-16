import type { TopicGuideView } from "../contracts/dto.js";
import { topicGuideSchema, type TopicGuide } from "../contracts/topicGuide.js";

export function readTeacherTopicGuide(value: unknown): TopicGuide | null {
  const parsed = topicGuideSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function buildTopicsView(guide: TopicGuide, pdfName: string): TopicGuideView {
  return { pdfName, topics: guide.topics.map(({ probeIdeas: _probeIdeas, ...topic }) => topic) };
}
