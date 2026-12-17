import { interviewTimes } from "../live/offlineTime.js";
import type { AssignmentStatus, EvaluationStatus, InterviewAccessGrantType, InterviewAttemptStatus } from "../../generated/prisma/enums.js";
import { isStartWindowOpen, startWindowClosesAt } from "../../services/interviewPolicy.service.js";
import { remainingGrantAttempts } from "../../services/participantPolicy.service.js";
import type { ClassView, StudentRow } from "../contracts/dto.js";
import { markingResultSchema, type MarkedTopic } from "../contracts/marking.js";
import type { Topic, TopicGuide } from "../contracts/topicGuide.js";
import { topicVerdict } from "../scoring.js";

type Score = number | { toNumber(): number };

export type EffectiveScoreEvaluation = {
  status: EvaluationStatus;
  aiScore: Score | null;
  teacherScore: Score | null;
};

type Evaluation = EffectiveScoreEvaluation & {
  needsReview: boolean;
  reviewResolvedAt: Date | null;
  result?: unknown;
};

type Attempt = {
  id: string;
  attemptNumber: number;
  status: InterviewAttemptStatus;
  startedAt: Date | null;
  endedAt: Date | null;
  disconnections: unknown;
  disconnectedAt: Date | null;
  reservationExpiresAt: Date | null;
  slotConsumedAt: Date | null;
  slotRefundedAt: Date | null;
  evaluation: Evaluation | null;
};

type Grant = {
  id: string;
  type: InterviewAccessGrantType;
  createdAt: Date;
  opensAt: Date;
  slotStartsAt: Date | null;
  closesAt: Date;
  revokedAt: Date | null;
  maxAttempts: number;
  attempts: Attempt[];
};

export type TeacherParticipantRow = {
  id: string;
  student: { fullName: string | null; email: string };
  grants: readonly Grant[];
};

export type TeacherAssignmentRow = {
  id: string;
  title: string;
  classroomId: string;
  interviewFrom: Date;
  interviewTo: Date;
  dueAt: Date;
  status: AssignmentStatus;
  prepareStatus: ClassView["header"]["prepareStatus"];
  guide: TopicGuide | null;
  participants: readonly TeacherParticipantRow[];
};

function latestGrant(grants: readonly Grant[]) {
  return grants.reduce<Grant | null>((latest, grant) => {
    if (!latest) return grant;
    const order = grant.createdAt.getTime() - latest.createdAt.getTime()
      || (grant.slotStartsAt?.getTime() ?? 0) - (latest.slotStartsAt?.getTime() ?? 0)
      || grant.id.localeCompare(latest.id);
    return order > 0 ? grant : latest;
  }, null);
}

export function effectiveReadyScore(evaluation: EffectiveScoreEvaluation | null | undefined) {
  if (evaluation?.status !== "READY") return null;
  const score = evaluation.teacherScore ?? evaluation.aiScore;
  return typeof score === "number" ? score : score?.toNumber() ?? null;
}

export function isTakenAttempt(attempt: Pick<Attempt, "status" | "startedAt" | "endedAt"> & { evaluation: Pick<Evaluation, "status"> | null }) {
  return attempt.evaluation?.status === "READY" || attempt.status === "COMPLETED"
    || (attempt.status === "TECHNICAL_FAILURE" && attempt.startedAt !== null && attempt.endedAt !== null);
}

function summarizeParticipant(participant: TeacherParticipantRow, assignment: TeacherAssignmentRow, now: Date) {
  const attempts = participant.grants.flatMap(grant => grant.attempts).sort((a, b) => b.attemptNumber - a.attemptNumber);
  const counted = attempts.find(attempt => attempt.evaluation?.status === "READY");
  const latestTaken = attempts.find(isTakenAttempt);
  const live = attempts.find(attempt => attempt.status === "IN_PROGRESS" || attempt.status === "COMPLETING"
    || (attempt.status === "CREATED" && attempt.reservationExpiresAt && attempt.reservationExpiresAt > now));
  const original = latestGrant(participant.grants.filter(grant => grant.type === "ORIGINAL" && !grant.revokedAt));
  const isPublished = assignment.status === "PUBLISHED" && assignment.prepareStatus === "READY";
  const retake = isPublished ? latestGrant(participant.grants.filter(grant => grant.type === "RETAKE"
    && isStartWindowOpen(assignment, grant, now) && remainingGrantAttempts(grant, now) > 0)) : null;
  const cutoff = original ? startWindowClosesAt(assignment, original) : assignment.dueAt;
  const missedDeadline = (isPublished || assignment.status === "CLOSED" || assignment.status === "ARCHIVED") && now >= cutoff;
  const pending = latestTaken?.evaluation?.status === "READY" ? undefined : latestTaken;

  let status: StudentRow["status"] = "not_taken";
  if (live) status = "in_interview";
  else if (retake) status = "retake_open";
  else if (pending) status = pending.evaluation?.status === "FAILED" ? "marking_failed" : "marking";
  else if (counted) status = counted.evaluation?.teacherScore === null ? "marked" : "edited";
  else if (missedDeadline) status = "missed_deadline";

  const row: Omit<StudentRow, "topicVerdicts"> = {
    participantId: participant.id,
    attemptId: counted?.id ?? latestTaken?.id ?? live?.id ?? null,
    markingAttemptId: pending?.id ?? null,
    name: participant.student.fullName?.trim() || participant.student.email,
    roll: null,
    slotStartsAt: (retake ?? original)?.slotStartsAt?.toISOString() ?? null,
    takenAt: counted?.startedAt?.toISOString() ?? null,
    retakeClosesAt: retake?.closesAt.toISOString() ?? null,
    status,
    needsReview: Boolean(counted?.evaluation?.needsReview && !counted.evaluation.reviewResolvedAt),
    score: effectiveReadyScore(counted?.evaluation),
  };
  const durationSec = counted ? interviewTimes(counted).durationSec : null;
  return {
    row, taken: Boolean(latestTaken), inInterview: Boolean(live), durationSec,
    markingFailed: pending?.evaluation?.status === "FAILED", markingResult: counted?.evaluation?.result,
  };
}

export function summarizeTeacherAssignment(assignment: TeacherAssignmentRow, now: Date) {
  const participants = assignment.participants.map(participant => summarizeParticipant(participant, assignment, now));
  const scores = participants.flatMap(({ row }) => row.score === null ? [] : [row.score]).sort((a, b) => a - b);
  const middle = Math.floor(scores.length / 2);
  const median = scores.length === 0 ? null : scores.length % 2
    ? scores[middle]
    : Math.round((Math.round(scores[middle - 1] * 10) + Math.round(scores[middle] * 10)) / 2) / 10;

  const originals = assignment.participants.flatMap(participant => participant.grants)
    .filter(grant => grant.type === "ORIGINAL" && !grant.revokedAt);
  const legacySlots = originals.length > 0 && originals.every(grant => grant.slotStartsAt !== null);
  const firstSlot = originals.reduce<Date | null>((first, { slotStartsAt }) => {
    if (!slotStartsAt) return first;
    return !first || slotStartsAt < first ? slotStartsAt : first;
  }, null);
  const lastClose = originals.reduce<Date | null>((last, { closesAt }) =>
    !last || closesAt > last ? closesAt : last, null);
  const deadlinePassed = now >= assignment.dueAt;

  let state: ClassView["header"]["state"];
  if (assignment.prepareStatus === "FAILED") state = "failed";
  else if (assignment.status === "CLOSED" || assignment.status === "ARCHIVED") state = "finished";
  else if (assignment.prepareStatus !== "READY") state = "preparing";
  else if (deadlinePassed || (legacySlots && lastClose && now >= lastClose)) state = "finished";
  else if (legacySlots) state = firstSlot && firstSlot > now ? "scheduled" : "running";
  else state = "open";

  const taken = participants.filter(participant => participant.taken).length;
  const header: ClassView["header"] = {
    id: assignment.id,
    title: assignment.title,
    classroomId: assignment.classroomId,
    interviewFrom: assignment.interviewFrom.toISOString().slice(0, 10),
    interviewTo: assignment.interviewTo.toISOString().slice(0, 10),
    topicCount: assignment.guide?.topics.length ?? 0,
    prepareStatus: assignment.prepareStatus,
    deadline: assignment.dueAt.toISOString(),
    deadlinePassed,
    participants: participants.length,
    taken,
    inInterview: participants.filter(participant => participant.inInterview).length,
    notTaken: participants.filter(participant => !participant.taken && !participant.inInterview).length,
    belowFive: scores.filter(score => score < 5).length,
    toCheck: participants.filter(({ row }) => row.needsReview).length,
    done: taken,
    total: participants.length,
    missed: participants.filter(({ row }) => row.status === "missed_deadline").length,
    median,
    state,
  };
  return { header, scores, participants };
}

function summarizeTopic(topic: Topic, marks: readonly (MarkedTopic | undefined)[]) {
  const verdicts = marks.map(mark => mark ? topicVerdict(mark.points) : "not_asked");
  const beliefCounts = new Map<string, number>();
  for (const mark of marks) {
    const beliefs = new Set(mark?.wrongStatements.map(statement => statement.matchesWrongBeliefId));
    for (const id of beliefs) {
      if (id !== null) beliefCounts.set(id, (beliefCounts.get(id) ?? 0) + 1);
    }
  }
  let commonMistake: ClassView["topics"][number]["commonMistake"] = null;
  for (const belief of topic.wrongBeliefs) {
    const count = beliefCounts.get(belief.id) ?? 0;
    if (count > (commonMistake?.count ?? 0)) commonMistake = { text: belief.text, count };
  }

  const summary = {
    id: topic.id,
    name: topic.name,
    kind: topic.kind,
    understood: verdicts.filter(verdict => verdict === "understood").length,
    partly: verdicts.filter(verdict => verdict === "partly").length,
    notUnderstood: verdicts.filter(verdict => verdict === "not").length,
    commonMistake,
  };
  const assessed = summary.understood + summary.partly + summary.notUnderstood;
  return { summary, verdicts, notUnderstoodShare: assessed === 0 ? 0 : summary.notUnderstood / assessed };
}

/** How many marks fall in each whole mark from 0 to 10. */
export function scoreDistribution(scores: readonly number[]) {
  const distribution = Array<number>(11).fill(0);
  for (const score of scores) distribution[Math.floor(score)]++;
  return distribution;
}

export function buildClassView(assignment: TeacherAssignmentRow, now: Date): ClassView {
  const { header, scores, participants } = summarizeTeacherAssignment(assignment, now);
  const marks = participants.map(({ markingResult }) => {
    const parsed = markingResultSchema.safeParse(markingResult);
    return new Map(parsed.data?.topics.map(mark => [mark.topicId, mark]));
  });
  const topics = (assignment.guide?.topics ?? [])
    .map(topic => summarizeTopic(topic, marks.map(student => student.get(topic.id))))
    .sort((a, b) => b.notUnderstoodShare - a.notUnderstoodShare);

  const durations = participants.flatMap(({ durationSec }) => durationSec === null ? [] : [durationSec]);
  return {
    header,
    topics: topics.map(topic => topic.summary),
    distribution: scoreDistribution(scores),
    median: header.median,
    belowFive: header.belowFive,
    interviewed: header.taken,
    total: header.participants,
    avgDurationSec: durations.length ? durations.reduce((sum, duration) => sum + duration, 0) / durations.length : null,
    students: participants.map(({ row }, index) => ({
      ...row,
      topicVerdicts: topics.map(topic => topic.verdicts[index]),
    })).sort((a, b) => (a.score ?? Infinity) - (b.score ?? Infinity) || a.name.localeCompare(b.name)),
  };
}
