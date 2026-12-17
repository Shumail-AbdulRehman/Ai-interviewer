import type { AnswerDetails, PointUpdate, QuestionDetails, SimplerStep, TopicEndReason } from "../contracts/coverage.js";
import type { LiveExaminerAction, LiveMove, LiveVerdict, TurnIntent } from "../contracts/liveTurn.js";
import type { Topic, TopicGuide } from "../contracts/topicGuide.js";
import {
  applyUpdates, openTargets, recordAsked, recordDontKnow, revisitTargets, startTopic, topicOutcome, weakTopics,
  type TopicRecord,
} from "./coverage.js";
import { closingNoticeStartSec, EXTENDED_BUDGET, interviewBudget, type InterviewBudget } from "./interviewBudget.js";

// The socket activation adapter uses the same cap when it saves finishBy.
export { HARD_CLOSE_SEC } from "./interviewBudget.js";

/** The opening question and up to five follow-ups. */
export const MAX_TOPIC_QUESTIONS = 6;
const MAX_REVISIT_QUESTIONS = 2;
const MAX_REPLY_FAILURES = 2;
const MAX_REPEATS_PER_QUESTION = 2;
/** Easier words, then an example, then small parts. */
const SIMPLER_STEPS = 3;
const THINK_TIME_SEC = 30;

const questionCounters = { clarifyCount: 0, repeatCount: 0, timeGranted: false };

type ExaminerLanguage = "en" | "ur";

export type TopicState = {
  readonly kind: Topic["kind"];
  readonly record: TopicRecord;
  readonly questionsAsked: number;
  /** Set when the examiner left the topic. A return visit does not clear it. */
  readonly ended?: TopicEndReason;
  readonly revisitQuestions: number;
  readonly revisitEnded: boolean;
  /** Replies in a row that could not be used. */
  readonly failures: number;
  readonly usedEasier: boolean;
  /** How often the student did not understand the current question. */
  readonly clarifyCount: number;
  readonly unclearStreak: number;
  readonly repeatCount: number;
  readonly timeGranted: boolean;
};

export type InterviewState = {
  readonly budget: InterviewBudget;
  /** The interview has been given more time. This happens once at most. */
  readonly extended: boolean;
  /** Core topics, then extras. */
  readonly topicOrder: readonly string[];
  readonly topics: Readonly<Record<string, TopicState>>;
  readonly activeTopicId: string | null;
  readonly revisiting: boolean;
  readonly topicStartedAtSec: number;
  readonly elapsedSec: number;
  readonly closing: boolean;
  readonly language: ExaminerLanguage;
  readonly oneMinuteNoticeGiven: boolean;
};

export type InterviewStep =
  | { kind: "follow_up"; topicId: string; targetPointId?: string }
  | { kind: "open_topic"; topicId: string }
  | { kind: "revisit"; topicId: string; targetPointId: string }
  | { kind: "close" };

/** What the examiner learned from one answer. */
export type AnswerResult = {
  verdict: LiveVerdict | null;
  /** Null when there was no usable judgement. */
  move: LiveMove | null;
  /** The point the model's question is about. */
  targetPointId?: string;
  /** Undefined when the updates have not arrived, or could not be read. */
  updates?: readonly PointUpdate[];
};

export type InterviewTurn = {
  topicId: string;
  elapsedSec: number;
  intent: TurnIntent;
  result?: AnswerResult;
  detectedLanguage?: ExaminerLanguage;
  processQuestion?: boolean;
};

type SameTopicAction =
  | { action: Exclude<LiveExaminerAction, "reassure_next" | "grant_time" | "rephrase"> }
  | { action: "rephrase"; simplerStep: SimplerStep }
  | { action: "grant_time"; silenceWindowSec: number | null };

export type TurnDecision = {
  state: InterviewState;
  language: ExaminerLanguage;
  one_minute_notice: boolean;
  topicEnd?: TopicEndReason;
} & (
  | { action: "judge_answer"; move: LiveMove; verdict: LiveVerdict | null; step: InterviewStep }
  | { action: "reassure_next"; step: Exclude<InterviewStep, { kind: "follow_up" }> }
  | { action: "close"; step: Extract<InterviewStep, { kind: "close" }> }
  | (SameTopicAction & { topicId: string })
);

const guideOrder = ({ topics }: TopicGuide) =>
  (["core", "extra"] as const).flatMap(kind => topics.filter(topic => topic.kind === kind).map(topic => topic.id));

export function initialState(guide: TopicGuide, budget = interviewBudget(guide), topicOrder = guideOrder(guide)): InterviewState {
  return {
    budget,
    extended: false,
    topicOrder,
    topics: Object.fromEntries(guide.topics.map(topic => [topic.id, {
      kind: topic.kind, record: startTopic(topic), questionsAsked: 0, revisitQuestions: 0, revisitEnded: false,
      failures: 0, usedEasier: false, unclearStreak: 0, ...questionCounters,
    }])),
    activeTopicId: null,
    revisiting: false,
    topicStartedAtSec: 0,
    elapsedSec: 0,
    closing: false,
    language: "ur",
    oneMinuteNoticeGiven: false,
  };
}

function topicOf(state: InterviewState, topicId: string): TopicState {
  if (!Object.hasOwn(state.topics, topicId)) throw new RangeError("Unknown interview topic");
  return state.topics[topicId];
}

function withTopic(state: InterviewState, topicId: string, changes: Partial<TopicState>): InterviewState {
  return { ...state, topics: { ...state.topics, [topicId]: { ...topicOf(state, topicId), ...changes } } };
}

/** Whether the active topic is finished for this visit. */
function left(state: InterviewState, topicId: string): boolean {
  const topic = topicOf(state, topicId);
  return state.revisiting ? topic.revisitEnded : topic.ended !== undefined;
}

function leave(state: InterviewState, topicId: string, reason: TopicEndReason): InterviewState {
  if (left(state, topicId)) return state;
  return withTopic(state, topicId, state.revisiting ? { revisitEnded: true } : { ended: reason });
}

export function shouldClose(state: InterviewState, elapsedSec: number): boolean {
  return state.closing || elapsedSec >= state.budget.softCloseSec;
}

function overTopicShare(state: InterviewState, topicId: string, elapsedSec: number): boolean {
  if (state.revisiting) return elapsedSec >= state.budget.targetSec;
  const topic = topicOf(state, topicId);
  // Two questions are always worth finishing. After that, leave the other core topics their share of the time.
  if (topic.questionsAsked < 2) return false;
  if (elapsedSec >= state.budget.targetSec) return true;
  const waiting = state.topicOrder.filter(id => id !== topicId && state.topics[id].kind === "core" && state.topics[id].ended === undefined).length;
  const share = (state.budget.targetSec - state.topicStartedAtSec) / (waiting + 1);
  return elapsedSec - state.topicStartedAtSec > share;
}

/** Why the active topic has to end whatever the next answer shows, or undefined while another question is possible. */
function limitReached(state: InterviewState, topicId: string, elapsedSec: number): "limit" | "time" | undefined {
  const topic = topicOf(state, topicId);
  if (shouldClose(state, elapsedSec) || overTopicShare(state, topicId, elapsedSec)) return "time";
  if (state.revisiting ? topic.revisitQuestions >= MAX_REVISIT_QUESTIONS : topic.questionsAsked >= MAX_TOPIC_QUESTIONS) return "limit";
}

/** Points nobody asked about, because the topic had to make room for the others. */
function unaskedTargets(topic: TopicState): string[] {
  if (topic.ended !== "time" || topicOutcome(topic.record) === "stuck") return [];
  return openTargets(topic.record).filter(id => topic.record.points[id].asked === 0);
}

/** What is worth coming back to a topic for. Only an interview with more time also asks what was left out. */
function returnTargets(state: InterviewState, topicId: string): string[] {
  const topic = topicOf(state, topicId);
  const weak = revisitTargets(topic.record);
  return state.extended && topic.kind === "core" ? [...new Set([...weak, ...unaskedTargets(topic)])] : weak;
}

function targetsFor(state: InterviewState, topicId: string): string[] {
  return state.revisiting ? returnTargets(state, topicId) : openTargets(topicOf(state, topicId).record);
}

/** Whether something important is still open: a core topic nobody opened, or one that is half finished and not simply unknown. */
function needsMoreTime(state: InterviewState): boolean {
  return state.topicOrder.some(id => {
    const topic = state.topics[id];
    if (topic.kind !== "core") return false;
    if (topic.ended === undefined) {
      return topic.questionsAsked === 0 || (topicOutcome(topic.record) === undefined && openTargets(topic.record).length > 0);
    }
    if (topic.ended === "stuck" || topic.revisitEnded) return false;
    return revisitTargets(topic.record).length > 0 || unaskedTargets(topic).length > 0;
  });
}

/** Give the interview up to 15 minutes when its planned time is over and important points are still open. */
export function giveMoreTime(state: InterviewState, elapsedSec: number): InterviewState {
  if (state.extended || state.closing || elapsedSec < closingNoticeStartSec(state.budget) || !needsMoreTime(state)) return state;
  return { ...state, budget: EXTENDED_BUDGET, extended: true, oneMinuteNoticeGiven: false };
}

export type ReplyPlan = {
  /** False when the topic ends after this answer, so the model only has to judge it. */
  mayFollowUp: boolean;
  /** Points a follow-up may target, best first. */
  targets: string[];
  /** The last follow-up added nothing. If this answer adds nothing either, it is time to move on. */
  lastChance: boolean;
};

/** What the model may do with the answer that is being given now. */
export function planReply(state: InterviewState, topicId: string, elapsedSec: number): ReplyPlan {
  const targets = targetsFor(state, topicId);
  return {
    mayFollowUp: limitReached(state, topicId, elapsedSec) === undefined && targets.length > 0,
    targets,
    lastChance: topicOf(state, topicId).record.idle > 0,
  };
}

function nextTopic(state: InterviewState, elapsedSec: number): Exclude<InterviewStep, { kind: "follow_up" }> {
  // The last minute is only for finishing a topic that is already open.
  if (shouldClose(state, elapsedSec) || elapsedSec >= state.budget.targetSec) return { kind: "close" };
  const unopened = (kind: Topic["kind"]) => state.topicOrder.find(id =>
    state.topics[id].kind === kind && state.topics[id].ended === undefined && state.topics[id].questionsAsked === 0);

  const core = unopened("core");
  if (core !== undefined) return { kind: "open_topic", topicId: core };
  const records = Object.fromEntries(state.topicOrder.map(id => [id, state.topics[id].record]));
  const weak = [...weakTopics(records, state.topicOrder), ...state.topicOrder].find(id => {
    const topic = state.topics[id];
    return topic.ended !== undefined && topic.ended !== "stuck" && !topic.revisitEnded && returnTargets(state, id).length > 0;
  });
  if (weak !== undefined) return { kind: "revisit", topicId: weak, targetPointId: returnTargets(state, weak)[0] };
  // The extra minutes are only for what matters most.
  const extra = state.extended ? undefined : unopened("extra");
  return extra === undefined ? { kind: "close" } : { kind: "open_topic", topicId: extra };
}

/** The examiner's next question, given everything recorded so far. */
export function nextStep(state: InterviewState, elapsedSec: number): InterviewStep {
  if (shouldClose(state, elapsedSec)) return { kind: "close" };
  const { activeTopicId } = state;
  if (activeTopicId !== null && !left(state, activeTopicId) && limitReached(state, activeTopicId, elapsedSec) === undefined) {
    const [targetPointId] = targetsFor(state, activeTopicId);
    if (targetPointId !== undefined) return { kind: "follow_up", topicId: activeTopicId, targetPointId };
  }
  return nextTopic(state, elapsedSec);
}

/** Record a question once it is put to the student. Asking the same words again does not count as another question. */
export function recordQuestion(
  state: InterviewState, topicId: string, details: Partial<QuestionDetails>, elapsedSec = state.elapsedSec,
): InterviewState {
  const revisiting = details.revisit === true;
  const changedTopic = state.activeTopicId !== topicId || state.revisiting !== revisiting;
  let next = state;
  // A topic that was interrupted without a stored reason, for example by a lost connection.
  if (changedTopic && state.activeTopicId !== null) next = leave(state, state.activeTopicId, "limit");
  const topic = topicOf(next, topicId);
  const repeated = details.source === "repeat";
  next = withTopic(next, topicId, {
    ...(repeated ? {} : questionCounters),
    ...(!repeated && { unclearStreak: 0, record: recordAsked(topic.record, details.targetPointId) }),
    ...(!repeated && (revisiting ? { revisitQuestions: topic.revisitQuestions + 1 } : { questionsAsked: topic.questionsAsked + 1 })),
    ...(details.source === "easier" && { usedEasier: true }),
  });
  return {
    ...next, activeTopicId: topicId, revisiting, elapsedSec: Math.max(state.elapsedSec, elapsedSec),
    topicStartedAtSec: changedTopic ? Math.max(state.elapsedSec, elapsedSec) : state.topicStartedAtSec,
  };
}

/** Apply point updates. They can arrive after the examiner has already started the next question. */
export function recordUpdates(
  state: InterviewState, topicId: string, updates: readonly PointUpdate[], followUp: boolean,
): InterviewState {
  return withTopic(state, topicId, { record: applyUpdates(topicOf(state, topicId).record, updates, followUp) });
}

/** Whether the question being answered was a follow-up rather than the topic's opening question. */
export function answeringFollowUp(state: InterviewState, topicId: string): boolean {
  return state.revisiting || topicOf(state, topicId).questionsAsked > 1;
}

function recordIntent(
  topic: TopicState, intent: Exclude<TurnIntent, "answer">, processQuestion: boolean,
): { topic: TopicState } & (SameTopicAction | { action: "reassure_next" }) {
  if (intent !== "unclear") topic = { ...topic, unclearStreak: 0 };

  switch (intent) {
    case "skip_request":
      return { action: "reassure_next", topic };
    case "repeat_request": {
      const repeatCount = topic.repeatCount + 1;
      return { action: repeatCount <= MAX_REPEATS_PER_QUESTION ? "repeat" : "reassure_next", topic: { ...topic, repeatCount } };
    }
    case "unclear": {
      const unclearStreak = topic.unclearStreak + 1;
      return { action: unclearStreak < 2 ? "ask_again" : "reassure_next", topic: { ...topic, unclearStreak } };
    }
    case "think_time":
      return {
        action: "grant_time", silenceWindowSec: topic.timeGranted ? null : THINK_TIME_SEC,
        topic: { ...topic, timeGranted: true },
      };
    case "asks_examiner":
      return { action: processQuestion ? "process_reply" : "decline_and_reask", topic };
    case "clarify_request": {
      // Not understanding the question says nothing about what the student knows, so it never counts against them.
      const clarifyCount = topic.clarifyCount + 1;
      const asked = { ...topic, clarifyCount };
      return clarifyCount <= SIMPLER_STEPS
        ? { action: "rephrase", simplerStep: clarifyCount as SimplerStep, topic: asked } : { action: "reassure_next", topic: asked };
    }
    case "dont_know": {
      const record = recordDontKnow(topic.record);
      return {
        action: topicOutcome(record) === "stuck" || topic.usedEasier ? "reassure_next" : "easier",
        topic: { ...topic, record },
      };
    }
  }
}

/** Replay a stored answer after a reconnect, without choosing anything again. */
export function replayAnswer(state: InterviewState, topicId: string, turn: {
  intent: TurnIntent; elapsedSec: number; details: AnswerDetails; judged: boolean; leftTopic: boolean; processQuestion: boolean;
}): InterviewState {
  const { intent, details, judged, leftTopic, processQuestion } = turn;
  const followUp = answeringFollowUp(state, topicId);
  let next: InterviewState = { ...state, elapsedSec: Math.max(state.elapsedSec, turn.elapsedSec) };
  if (details.extended && !next.extended) next = { ...next, budget: EXTENDED_BUDGET, extended: true, oneMinuteNoticeGiven: false };
  if (intent === "answer") {
    next = withTopic(next, topicId, { failures: judged ? 0 : topicOf(next, topicId).failures + 1 });
    if (details.pointUpdates) next = recordUpdates(next, topicId, details.pointUpdates, followUp);
  } else next = withTopic(next, topicId, recordIntent(topicOf(next, topicId), intent, processQuestion).topic);
  // Interviews stored before end reasons existed only show that the examiner moved on.
  if (details.topicEnd ?? leftTopic) next = leave(next, topicId, details.topicEnd ?? "limit");
  return next;
}

/** Apply one finished answer and choose the examiner's next action, without any I/O. */
export function decideTurn(state: InterviewState, turn: InterviewTurn): TurnDecision {
  const { topicId, intent, result, processQuestion = false } = turn;
  const topic = topicOf(state, topicId);
  const elapsedSec = Math.max(state.elapsedSec, turn.elapsedSec);
  const language = turn.detectedLanguage ?? state.language;
  const closeDue = shouldClose(state, elapsedSec);
  const one_minute_notice = !closeDue && !state.oneMinuteNoticeGiven && elapsedSec >= closingNoticeStartSec(state.budget);
  let next: InterviewState = { ...state, elapsedSec, language, activeTopicId: topicId, oneMinuteNoticeGiven: state.oneMinuteNoticeGiven || one_minute_notice };

  const finish = <T extends object>(decided: T, reason: TopicEndReason) => {
    const step = nextTopic(next, elapsedSec);
    next = { ...next, closing: step.kind === "close" };
    return { ...decided, state: next, language, step, topicEnd: reason, one_minute_notice: one_minute_notice && step.kind !== "close" };
  };

  if (intent !== "answer") {
    if (closeDue) {
      next = { ...leave(next, topicId, "time"), closing: true };
      return { action: "close", step: { kind: "close" }, state: next, language, one_minute_notice: false, topicEnd: "time" };
    }
    const { topic: updated, ...decision } = recordIntent(topic, intent, processQuestion);
    next = withTopic(next, topicId, updated);
    if (decision.action !== "reassure_next") return { ...decision, state: next, topicId, language, one_minute_notice };
    next = leave(next, topicId, "stuck");
    return finish({ action: "reassure_next" as const }, "stuck");
  }

  const judged = result?.move != null;
  const verdict = result?.verdict ?? null;
  const failures = judged ? 0 : topic.failures + 1;
  next = withTopic(next, topicId, { failures, unclearStreak: 0 });
  if (result?.updates) next = recordUpdates(next, topicId, result.updates, answeringFollowUp(state, topicId));

  const targets = targetsFor(next, topicId);
  const outcome = topicOutcome(topicOf(next, topicId).record);
  let reason: TopicEndReason | undefined;
  if (outcome === "covered") reason = outcome;
  else if (closeDue) reason = "time";
  else if (failures >= MAX_REPLY_FAILURES) reason = "fault";
  // A return visit is only for the weak points, so it also ends when none of those is left.
  else {
    // A plateau was the reason to come back later, so on a return visit only the points that are left count.
    const stop = state.revisiting && outcome === "plateau" ? undefined : outcome;
    reason = limitReached(next, topicId, elapsedSec) ?? stop ?? (targets.length ? undefined : "plateau");
  }
  if (reason) {
    next = leave(next, topicId, reason);
    const decided = finish({ action: "judge_answer" as const, verdict }, reason);
    return { ...decided, move: decided.step.kind === "close" ? "close" : "next_topic" };
  }

  // The server picks the point. The model's own choice is kept when that point is still open.
  const chosen = result?.targetPointId;
  const targetPointId = chosen !== undefined && targets.includes(chosen) ? chosen : targets[0];
  const move = !judged || result.move === "next_topic" || result.move === "close" ? "target_gap" : result.move!;
  return {
    action: "judge_answer", verdict, move, step: { kind: "follow_up", topicId, targetPointId }, state: next, language, one_minute_notice,
  };
}

/** End a visit that has nothing new to ask, and choose what comes after it. */
export function skipVisit(decision: Extract<TurnDecision, { step: InterviewStep }>, topicId: string): TurnDecision {
  const returning = decision.step.kind === "revisit" || decision.state.revisiting;
  const visited = returning ? withTopic(decision.state, topicId, { revisitEnded: true }) : leave(decision.state, topicId, "plateau");
  const step = nextTopic(visited, visited.elapsedSec);
  const closing = step.kind === "close";
  const state = { ...visited, closing };
  const shared = { state, language: decision.language, topicEnd: decision.topicEnd ?? "plateau" as const, one_minute_notice: decision.one_minute_notice && !closing };
  if (decision.action === "judge_answer") return { ...shared, action: "judge_answer", verdict: decision.verdict, move: closing ? "close" : "next_topic", step };
  if (step.kind === "close" && decision.action === "close") return { ...shared, action: "close", step };
  return { ...shared, action: "reassure_next", step };
}
