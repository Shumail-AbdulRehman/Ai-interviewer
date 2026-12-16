import type { MarkedPoint, MarkedTopic } from "./contracts/marking.js";
import type { TopicGuide } from "./contracts/topicGuide.js";

type PointEvidence = Pick<MarkedPoint, "status" | "correctedLater">;

export type TopicVerdict = "understood" | "partly" | "not";

export function topicVerdict(points: readonly PointEvidence[]): TopicVerdict | "not_asked" {
  const asked = points.filter(point => point.status !== "not_asked");
  if (points.length > 0 && asked.length === 0) return "not_asked";
  const statuses = asked.map(({ status, correctedLater }) =>
    status === "contradicted" && correctedLater ? "stated_only" : status,
  );
  const hasReasoning = statuses.includes("shown_with_reasoning");
  if (statuses.includes("contradicted") || (!hasReasoning && !statuses.includes("stated_only"))) {
    return "not";
  }
  return hasReasoning && !statuses.includes("not_shown") ? "understood" : "partly";
}

export type ScoreAttemptInput = {
  guide: TopicGuide;
  markedTopics: readonly MarkedTopic[];
  askedTopicIds: Iterable<string>;
  endedBy: string;
  /** Topics the examiner had to leave because of a technical problem. */
  faultTopicIds?: Iterable<string>;
};

export type AttemptScore = {
  topicVerdicts: { topicId: string; verdict: TopicVerdict | "not_asked" }[];
  score: number | null;
  scoreStatus: "SCORED" | "INCOMPLETE";
};

const verdictScores: Record<TopicVerdict, number> = { understood: 1, partly: 0.5, not: 0 };
const missingEvidence: PointEvidence = { status: "not_shown", correctedLater: false };

export function scoreAttempt({ guide, markedTopics, askedTopicIds, endedBy, faultTopicIds = [] }: ScoreAttemptInput): AttemptScore {
  const asked = new Set(askedTopicIds);
  const faults = new Set(faultTopicIds);
  const marks = new Map(markedTopics.map(topic => [topic.topicId, topic]));
  const technicalFailure = endedBy === "TECHNICAL_FAILURE";
  let totalWeight = 0;
  let earned = 0;

  const topicVerdicts = guide.topics.map(({ id, kind, understandingPoints }) => {
    const weight = kind === "core" ? 2 : 1;
    const pointMarks = new Map(marks.get(id)?.points.map(point => [point.pointId, point]));
    const verdict = asked.has(id)
      ? topicVerdict(understandingPoints.map(point => pointMarks.get(point.id) ?? missingEvidence))
      : "not_asked" as const;
    if (verdict === "not_asked") {
      if (kind === "core" && !technicalFailure && !faults.has(id)) totalWeight += weight;
      return { topicId: id, verdict };
    }
    totalWeight += weight;
    earned += weight * verdictScores[verdict];
    return { topicId: id, verdict };
  });

  return {
    topicVerdicts,
    score: totalWeight === 0 ? null : Math.round((20 * earned) / totalWeight) / 2,
    scoreStatus: technicalFailure || totalWeight === 0 ? "INCOMPLETE" : "SCORED",
  };
}
