import type { TopicGuideView } from "./vivaTypes.ts";

type GuideTopic = TopicGuideView["topics"][number];

export function orderTopics<Topic extends Pick<GuideTopic, "kind">>(topics: readonly Topic[]): Topic[] {
  return [
    ...topics.filter(topic => topic.kind === "core"),
    ...topics.filter(topic => topic.kind === "extra"),
  ];
}

export function topicSourceLabel({ section, page }: { section?: string | null; page: number }): string {
  const label = section?.trim();
  const pageLabel = `Page ${page}`;
  if (!label || label === pageLabel) return pageLabel;

  const sectionLabel = /^\d+(?:\.\d+)*$/.test(label) ? `Section ${label}` : label;
  return `${sectionLabel}, page ${page}`;
}
