import type { AttemptMessageKind, EvaluationScoreStatus, EvaluationStatus, InterviewAttemptStatus } from "../../generated/prisma/enums.js";
import type { StudentReport } from "../contracts/dto.js";
import { LIVE_MOVE_LABELS, liveMoveSchema } from "../contracts/liveTurn.js";
import { markingResultSchema, type MarkedTopic } from "../contracts/marking.js";
import { topicGuideSchema } from "../contracts/topicGuide.js";
import { highlightSpans, verifyQuote, type HighlightQuote, type TranscriptMessage } from "../quotes.js";
import { CONNECTION_LOST } from "../jobs/completeAttempt.js";
import { interviewTimes } from "../live/offlineTime.js";
import { toReadableAnswer, toReadableText } from "../live/hindiScript.js";
import { scoreAttempt } from "../scoring.js";
import { effectiveReadyScore, isTakenAttempt, type EffectiveScoreEvaluation } from "./classView.js";

type ReportMessage = TranscriptMessage & {
  kind: AttemptMessageKind;
  topicId: string | null;
  move: string | null;
  displayContent: string | null;
  createdAt: Date;
};

type ReportEvaluation = {
  status: EvaluationStatus;
  aiScore: { toNumber(): number } | null;
  teacherScore: { toNumber(): number } | null;
  teacherScoreReason: string | null;
  scoreStatus: EvaluationScoreStatus | null;
  needsReview: boolean;
  reviewResolvedAt: Date | null;
  reviewReasons: string[];
  result: unknown;
};

export type StudentReportRow = {
  id: string;
  attemptNumber?: number;
  status: InterviewAttemptStatus;
  startedAt: Date | null;
  endedAt: Date | null;
  disconnections: unknown;
  disconnectedAt: Date | null;
  failureCode: string | null;
  assignmentSnapshot: unknown;
  participant: {
    id: string;
    assignmentId: string;
    student: { fullName: string | null; email: string };
    attempts?: readonly EarlierAttemptRow[];
  };
  messages: readonly ReportMessage[];
  evaluation: ReportEvaluation | null;
};

type EarlierAttemptRow = Pick<StudentReportRow, "id" | "status" | "startedAt" | "endedAt"> & {
  attemptNumber: number;
  evaluation: EffectiveScoreEvaluation | null;
};

// The stored words are what was marked. Teachers read them in Roman Urdu when the service wrote Urdu in Hindi script.
const readable = (text: string | null | undefined) => text ? toReadableText(text) : null;

type ReportTopic = StudentReport["topics"][number];
const verdictOrder: Record<ReportTopic["verdict"], number> = { not: 0, partly: 1, understood: 2, not_asked: 3 };

function isQuestion(message: ReportMessage) {
  return message.role === "ASSISTANT" && message.kind !== "CLOSING" && message.content.trim() !== "";
}

function questionLabel(question: ReportMessage) {
  const move = liveMoveSchema.safeParse(question.move).data;
  return !move || move === "next_topic" ? "Opening question" : LIVE_MOVE_LABELS[move];
}

function probeTrail(messages: readonly ReportMessage[], mark: MarkedTopic | undefined) {
  type WrongEvidence = NonNullable<ReportTopic["steps"][number]["wrongStatements"]>[number];
  const wrongByAnswer = new Map<number, WrongEvidence[]>();
  const exposingQuestions = new Set<number>();
  const questionSequences = new Set(messages.filter(isQuestion).map(message => message.sequence));
  for (const statement of mark?.wrongStatements ?? []) {
    const { answerSequence, quote, why, correctIdea, exposedByQuestionSequence } = statement;
    const match = verifyQuote(messages, answerSequence, quote);
    if (!match.found) continue;

    const probe = exposedByQuestionSequence !== null && questionSequences.has(exposedByQuestionSequence)
      ? exposedByQuestionSequence : null;
    if (probe !== null) exposingQuestions.add(probe);
    const evidence = wrongByAnswer.get(answerSequence) ?? [];
    evidence.push({ start: match.start, end: match.end, why, correctIdea, exposedByQuestionSequence: probe });
    wrongByAnswer.set(answerSequence, evidence);
  }

  const quotesByAnswer = new Map<number, HighlightQuote[]>();
  const corrections = new Set<number>();
  const firstAnswerSequence = messages.find(message => message.role === "USER")?.sequence;
  for (const point of mark?.points ?? []) {
    for (const { answerSequence, text } of point.evidence) {
      const isCorrection = point.correctedLater && firstAnswerSequence !== undefined
        && answerSequence > firstAnswerSequence && verifyQuote(messages, answerSequence, text).found;
      if (isCorrection) corrections.add(answerSequence);
      if (isCorrection || point.status === "shown_with_reasoning" || point.status === "stated_only") {
        const quotes = quotesByAnswer.get(answerSequence) ?? [];
        if (!quotes.some(quote => quote.text === text)) quotes.push({ text, tone: "right" });
        quotesByAnswer.set(answerSequence, quotes);
      }
    }
  }

  const steps: ReportTopic["steps"] = [];
  function addStep(question: ReportMessage | null, answer: ReportMessage | null) {
    const wrongStatements = answer ? wrongByAnswer.get(answer.sequence) ?? [] : [];
    wrongStatements.sort((a, b) => a.start - b.start || a.end - b.end);
    const highlights = answer ? highlightSpans(answer.content, quotesByAnswer.get(answer.sequence) ?? []) : [];
    for (const { start, end } of wrongStatements) highlights.push({ start, end, tone: "wrong" });
    highlights.sort((a, b) => a.start - b.start || a.end - b.end);
    const shown = answer ? toReadableAnswer(answer.content, highlights) : null;
    steps.push({
      kind: question ? questionLabel(question) : "Student answer",
      question: readable(question?.content),
      answer: shown?.text ?? null,
      questionSequence: question?.sequence ?? null,
      answerSequence: answer?.sequence ?? null,
      highlights: shown?.spans ?? [],
      broke: question !== null && answer !== null && exposingQuestions.has(question.sequence),
      wrongStatements: answer ? toReadableAnswer(answer.content, wrongStatements).spans : [],
      showsCorrection: answer !== null && corrections.has(answer.sequence),
    });
  }

  for (const [index, message] of messages.entries()) {
    if (isQuestion(message)) {
      const following = messages[index + 1];
      addStep(message, following?.role === "USER" ? following : null);
    } else if (message.role === "USER" && (wrongByAnswer.has(message.sequence) || corrections.has(message.sequence))) {
      const previous = messages[index - 1];
      if (!previous || !isQuestion(previous)) addStep(null, message);
    }
  }

  return steps;
}

export function buildStudentReport(row: StudentReportRow): StudentReport {
  const { attemptNumber, evaluation, startedAt, assignmentSnapshot, participant } = row;
  const ready = evaluation?.status === "READY" ? evaluation : null;
  const result = markingResultSchema.safeParse(ready?.result).data;
  const guide = topicGuideSchema.safeParse(
    assignmentSnapshot && typeof assignmentSnapshot === "object" && "topicGuide" in assignmentSnapshot
      ? assignmentSnapshot.topicGuide
      : assignmentSnapshot,
  ).data;
  const messages = [...row.messages].sort((a, b) => a.sequence - b.sequence);
  const topics: ReportTopic[] = [];

  if (guide && result) {
    const marks = new Map(result.topics.map(mark => [mark.topicId, mark]));
    const askedTopicIds = messages.filter(isQuestion).map(message => message.topicId)
      .filter((id): id is string => id !== null);
    const { topicVerdicts } = scoreAttempt({ guide, markedTopics: result.topics, askedTopicIds, endedBy: row.status });

    for (const [index, { id, name, kind }] of guide.topics.entries()) {
      const { verdict } = topicVerdicts[index];
      const mark = marks.get(id);
      const showFindings = verdict === "not" || verdict === "partly";
      const trail = verdict === "not_asked" ? [] : probeTrail(messages.filter(message => message.topicId === id), mark);
      const firstWrong = trail.find(step => step.wrongStatements?.length)?.wrongStatements?.[0];
      topics.push({
        id, name, kind, verdict,
        finding: showFindings ? readable(mark?.finding) : null,
        evidenceLine: verdict === "understood" ? readable(mark?.finding) : null,
        steps: showFindings || firstWrong || trail.some(step => step.showsCorrection) ? trail : [],
        whatsWrong: showFindings ? readable(firstWrong?.why) : null,
        correctIdea: showFindings ? firstWrong?.correctIdea ?? null : null,
      });
    }
    topics.sort((a, b) => verdictOrder[a.verdict] - verdictOrder[b.verdict] || Number(a.kind === "extra") - Number(b.kind === "extra"));
  }

  return {
    student: { name: participant.student.fullName?.trim() || participant.student.email, roll: null },
    attempt: {
      id: row.id,
      assignmentId: participant.assignmentId,
      participantId: participant.id,
      startedAt: startedAt?.toISOString() ?? null,
      ...interviewTimes(row),
      connectionLost: row.failureCode === CONNECTION_LOST,
      markingStatus: ready ? "marked" : evaluation?.status === "FAILED" ? "marking_failed" : "marking",
    },
    aiScore: ready?.aiScore?.toNumber() ?? null,
    teacherScore: evaluation?.teacherScore?.toNumber() ?? null,
    teacherReason: evaluation?.teacherScoreReason ?? null,
    scoreStatus: ready?.scoreStatus ?? null,
    summary: readable(result?.summary),
    needsReview: Boolean(ready?.needsReview && !ready.reviewResolvedAt),
    reviewReasons: ready?.reviewReasons ?? [],
    earlierAttempts: (participant.attempts ?? [])
      .filter(attempt => attemptNumber !== undefined && attempt.attemptNumber < attemptNumber && isTakenAttempt(attempt))
      .sort((a, b) => b.attemptNumber - a.attemptNumber)
      .map(attempt => ({
        attemptId: attempt.id, takenAt: attempt.startedAt?.toISOString() ?? null, score: effectiveReadyScore(attempt.evaluation),
      })),
    topics,
    transcript: messages.map(({ sequence, role, content, displayContent, createdAt }) => ({
      sequence, speaker: role === "ASSISTANT" ? "examiner" : "student", text: toReadableText(content),
      displayText: readable(displayContent), createdAt: createdAt.toISOString(),
    })),
  };
}
