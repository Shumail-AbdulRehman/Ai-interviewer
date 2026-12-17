import { readAnswerDetails, readQuestionDetails, type TopicEndReason } from "../contracts/coverage.js";
import type { MarkingResult } from "../contracts/marking.js";

type Message = { role: string; topicId: string | null; timing: unknown };

/** Why the examiner left each topic the last time. Interviews stored before this was recorded have no reasons. */
function topicEnds(messages: readonly Message[]) {
  const ends = new Map<string, TopicEndReason>();
  for (const { role, topicId, timing } of messages) {
    const reason = role === "USER" ? readAnswerDetails(timing).topicEnd : undefined;
    if (topicId !== null && reason) ends.set(topicId, reason);
  }
  return ends;
}

/** Topics the examiner had to leave because its replies failed. */
export function faultTopics(messages: readonly Message[]): string[] {
  return [...topicEnds(messages)].filter(([, reason]) => reason === "fault").map(([topicId]) => topicId);
}

/** Mark points the interview never got to, so a student is only judged on what they were asked. */
export function withUnaskedPoints(result: MarkingResult, messages: readonly Message[], connectionLost = false): MarkingResult {
  const ends = topicEnds(messages);
  const openTopicId = connectionLost ? messages.findLast(({ topicId }) => topicId !== null)?.topicId : undefined;
  const targeted = new Set(messages.flatMap(({ role, timing }) =>
    role === "ASSISTANT" ? readQuestionDetails(timing).targetPointId ?? [] : []));
  return {
    ...result,
    topics: result.topics.map(topic => {
      const reason = ends.get(topic.topicId);
      const cutShort = reason === "time" || reason === "fault" || (!reason && topic.topicId === openTopicId);
      if (!cutShort) return topic;
      return {
        ...topic,
        points: topic.points.map(point =>
          point.status === "not_shown" && !point.evidence.length && !targeted.has(point.pointId)
            ? { ...point, status: "not_asked" as const } : point),
      };
    }),
  };
}
