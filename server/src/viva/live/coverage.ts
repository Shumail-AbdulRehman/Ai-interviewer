import type { CoverageStatus, PointUpdate, TopicCoverage } from "../contracts/coverage.js";
import type { Topic } from "../contracts/topicGuide.js";

/** The examiner never asks about one point more often than this in one visit. */
export const MAX_QUESTIONS_PER_POINT = 2;
/** Coming back to a topic later is worth one more try, even for a point that has had all its questions. */
const MAX_WITH_REVISIT = MAX_QUESTIONS_PER_POINT + 1;
const IDLE_FOLLOW_UPS = 2;
const STUCK_ANSWERS = 2;

export type TopicRecord = {
  readonly points: TopicCoverage;
  /** Follow-ups in a row whose answer changed no point. */
  readonly idle: number;
  /** How often the student said they do not know. */
  readonly dontKnow: number;
  /** Open points that the latest answer moved forward, so the conversation stays on them. */
  readonly moving: readonly string[];
};

const weakness: Record<Exclude<CoverageStatus, "met">, number> = { contradicted: 0, partly: 1, none: 2 };

export function startTopic(topic: Pick<Topic, "understandingPoints">): TopicRecord {
  return {
    points: Object.fromEntries(topic.understandingPoints.map(point => [point.id, { status: "none", note: "", asked: 0 }])),
    idle: 0, dontKnow: 0, moving: [],
  };
}

export function recordAsked(record: TopicRecord, pointId: string | undefined): TopicRecord {
  if (pointId === undefined || !Object.hasOwn(record.points, pointId)) return record;
  const point = record.points[pointId];
  return { ...record, points: { ...record.points, [pointId]: { ...point, asked: point.asked + 1 } } };
}

export function recordDontKnow(record: TopicRecord): TopicRecord {
  return { ...record, dontKnow: record.dontKnow + 1, moving: [] };
}

// What was shown stays shown: only a contradiction can take a point back.
function nextStatus(before: CoverageStatus, after: CoverageStatus): CoverageStatus {
  if (after === "contradicted") return after;
  if (before === "met" || after === "none") return before;
  return after;
}

/** Apply what one answer showed. Pass the follow-up flag so an unhelpful opening answer does not count as a plateau. */
export function applyUpdates(record: TopicRecord, updates: readonly PointUpdate[], followUp: boolean): TopicRecord {
  const points = { ...record.points };
  const moving: string[] = [];
  let changed = false;
  for (const { id, status, note } of updates) {
    if (!Object.hasOwn(points, id)) continue;
    const before = points[id];
    const after = nextStatus(before.status, status);
    if (after !== before.status) {
      changed = true;
      if (after !== "met") moving.push(id);
    }
    points[id] = { ...before, status: after, note: note ?? before.note };
  }
  return { ...record, points, moving, idle: changed || !followUp ? 0 : record.idle + 1 };
}

/** Points the examiner may still ask about, best first. */
export function openTargets(record: TopicRecord, limit = MAX_QUESTIONS_PER_POINT): string[] {
  const open = Object.entries(record.points).flatMap(([id, point], order) =>
    point.status === "met" || point.asked >= limit ? [] : [{
      id, order, asked: point.asked, rank: weakness[point.status], moving: record.moving.includes(id),
    }]);
  // Stay on a point while the answers move it forward. Otherwise give every point its first question before repeating one.
  open.sort((a, b) => Number(b.moving) - Number(a.moving) || a.asked - b.asked || a.rank - b.rank || a.order - b.order);
  return open.map(point => point.id);
}

export type CoverageOutcome = "covered" | "plateau" | "stuck";

/** Why this topic is finished, or undefined while there is something useful left to ask. */
export function topicOutcome(record: TopicRecord): CoverageOutcome | undefined {
  const points = Object.values(record.points);
  if (points.every(point => point.status === "met")) return "covered";
  if (record.dontKnow >= STUCK_ANSWERS) return "stuck";
  const targets = openTargets(record);
  if (!targets.length) return "plateau";
  // Leaving with a point never raised would be unfair, so a plateau needs every open point to have had its question.
  if (record.idle >= IDLE_FOLLOW_UPS && targets.every(id => record.points[id].asked > 0)) return "plateau";
}

/** Half-understood or contradicted points that are worth one more visit. */
export function revisitTargets(record: TopicRecord): string[] {
  if (record.dontKnow >= STUCK_ANSWERS) return [];
  return openTargets(record, MAX_WITH_REVISIT).filter(id => record.points[id].status !== "none");
}

/** Topics to come back to, weakest first. */
export function weakTopics(records: Readonly<Record<string, TopicRecord>>, order: readonly string[]): string[] {
  const weak = order.flatMap((id, position) => {
    const targets = revisitTargets(records[id]);
    if (!targets.length) return [];
    return [{ id, position, rank: Math.min(...targets.map(point => weakness[records[id].points[point].status as "partly"])) }];
  });
  return weak.sort((a, b) => a.rank - b.rank || a.position - b.position).map(topic => topic.id);
}

const described: Record<CoverageStatus, string | undefined> = {
  met: "explained", partly: "partly explained", contradicted: "mixed up", none: undefined,
};

/** One line about an earlier topic, in the student's own words, so a later question can refer back to it. */
export function summarizeTopic(topic: Pick<Topic, "name">, record: TopicRecord): string | undefined {
  const said = Object.values(record.points).flatMap(({ status, note }) =>
    described[status] && note ? [`${described[status]} "${note}"`] : []);
  return said.length ? `${topic.name}: ${said.join("; ")}` : undefined;
}
