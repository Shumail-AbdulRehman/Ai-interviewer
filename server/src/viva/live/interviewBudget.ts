import type { TopicGuide } from "../contracts/topicGuide.js";

const CORE_TOPIC_SEC = 165;
const EXTRA_TOPIC_SEC = 60;
const MIN_TARGET_SEC = 300;
const MAX_TARGET_SEC = 660;
const OPEN_TOPIC_GRACE_SEC = 60;
const CLOSING_NOTICE_SEC = 60;
/** No interview lasts longer than this. Most are planned to end much earlier. */
export const HARD_CLOSE_SEC = 900;

export type InterviewBudget = { targetSec: number; softCloseSec: number; hardCloseSec: number };

/** The plan of an interview that still has important things to ask when its planned time is over. */
export const EXTENDED_BUDGET: InterviewBudget = {
  targetSec: HARD_CLOSE_SEC - OPEN_TOPIC_GRACE_SEC, softCloseSec: HARD_CLOSE_SEC, hardCloseSec: HARD_CLOSE_SEC,
};

export function closingNoticeStartSec(budget: InterviewBudget): number {
  return budget.softCloseSec - CLOSING_NOTICE_SEC;
}

/** Estimate from the guide's content and reserve up to a minute to finish an open topic. */
export function interviewBudget(guide: TopicGuide): InterviewBudget {
  const totalSec = guide.topics.reduce((seconds, topic) =>
    seconds + (topic.kind === "core" ? CORE_TOPIC_SEC : EXTRA_TOPIC_SEC), 0);
  const targetSec = Math.min(MAX_TARGET_SEC, Math.max(MIN_TARGET_SEC, totalSec));
  return {
    targetSec,
    softCloseSec: Math.min(HARD_CLOSE_SEC, targetSec + OPEN_TOPIC_GRACE_SEC),
    hardCloseSec: HARD_CLOSE_SEC,
  };
}
