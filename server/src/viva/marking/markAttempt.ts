import type { OpenAI } from "openai";
import type { Response, ResponseCreateParamsNonStreaming } from "openai/resources/responses/responses";
import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.js";
import { turnIntentSchema } from "../contracts/liveTurn.js";
import { modelMarkingResultSchema, type MarkingResult } from "../contracts/marking.js";
import { topicGuideSchema, type Topic } from "../contracts/topicGuide.js";
import { CONNECTION_LOST } from "../jobs/completeAttempt.js";
import type { MarkAttemptPayload } from "../queues.js";
import { verifyQuote } from "../quotes.js";
import { scoreAttempt } from "../scoring.js";
import { faultTopics, withUnaskedPoints } from "./unaskedPoints.js";
import { buildMarkingPrompt, MARKING_PROMPT_VERSION, type MarkingRepair } from "./markingPrompt.js";

const MARKING_TIMEOUT_MS = 90_000;
const attemptSelect = {
  status: true,
  failureCode: true,
  assignmentSnapshot: true,
  evaluation: { select: { status: true, generation: true, processingLeaseUntil: true } },
  messages: {
    orderBy: { sequence: "asc" },
    select: { sequence: true, role: true, kind: true, content: true, topicId: true, move: true, timing: true },
  },
} as const satisfies Prisma.AssignmentInterviewAttemptSelect;

type MarkingAttempt = Prisma.AssignmentInterviewAttemptGetPayload<{ select: typeof attemptSelect }>;
type Message = MarkingAttempt["messages"][number];

export type MarkAttemptInput = Pick<MarkAttemptPayload, "attemptId"> & Partial<Pick<MarkAttemptPayload, "generation">>;

export type MarkAttemptDeps = {
  db: {
    assignmentInterviewAttempt: {
      findUnique(query: { where: { id: string }; select: typeof attemptSelect }): Promise<MarkingAttempt | null>;
    };
    interviewEvaluation: {
      updateMany(query: Prisma.InterviewEvaluationUpdateManyArgs): Promise<{ count: number }>;
    };
  };
  ai: {
    responses: {
      create(request: ResponseCreateParamsNonStreaming, options: OpenAI.RequestOptions): Promise<Pick<Response, "output_text" | "status">>;
    };
  };
  model: string;
  now(): Date;
};

const outputFormat = {
  type: "json_schema",
  name: "viva_marking",
  strict: true,
  schema: z.toJSONSchema(modelMarkingResultSchema),
} as const;

function readGuide(snapshot: MarkingAttempt["assignmentSnapshot"]) {
  const frozenGuide = snapshot && typeof snapshot === "object" && "topicGuide" in snapshot
    ? snapshot.topicGuide
    : snapshot;
  const parsed = topicGuideSchema.safeParse(frozenGuide);
  if (!parsed.success) throw new Error("The attempt's frozen topic guide is invalid or unavailable.");
  return parsed.data;
}

function isExaminerQuestion(message: Message) {
  return message.role === "ASSISTANT" && message.kind !== "CLOSING" && message.content.trim() !== "";
}

function readMarking(response: Pick<Response, "output_text" | "status">, askedTopics: readonly Topic[], messages: readonly Message[]) {
  if (response.status !== undefined && response.status !== "completed") return null;
  let raw: unknown;
  try {
    raw = JSON.parse(response.output_text);
  } catch {
    return null;
  }
  const parsed = modelMarkingResultSchema.safeParse(raw);
  if (!parsed.success || parsed.data.topics.length !== askedTopics.length) return null;

  const topics = new Map(askedTopics.map(topic => [topic.id, topic]));
  for (const mark of parsed.data.topics) {
    const topic = topics.get(mark.topicId);
    if (!topic || topic.understandingPoints.length !== mark.points.length) return null;
    topics.delete(mark.topicId);

    const pointIds = new Set(topic.understandingPoints.map(point => point.id));
    if (mark.points.some(point => !pointIds.delete(point.pointId))) return null;
    for (const statement of mark.wrongStatements) {
      const matchingIdExists = statement.matchesPointId !== null
        ? topic.understandingPoints.some(point => point.id === statement.matchesPointId)
        : topic.wrongBeliefs.some(belief => belief.id === statement.matchesWrongBeliefId);
      const questionExists = statement.exposedByQuestionSequence === null || messages.some(message =>
        message.sequence === statement.exposedByQuestionSequence && message.topicId === mark.topicId && isExaminerQuestion(message),
      );
      if (!matchingIdExists || !questionExists) return null;
    }
  }
  return parsed.data;
}

function verifyMarkingQuotes(result: MarkingResult, messages: readonly Message[]) {
  const failedQuotes: MarkingRepair["failedQuotes"] = [];
  const answers = new Map(messages.filter(message => message.role === "USER").map(message => [message.sequence, message]));

  function verifiedText(topicId: string, answerSequence: number, text: string, pointId?: string) {
    const answer = answers.get(answerSequence);
    if (answer?.topicId === topicId) {
      const match = verifyQuote([answer], answerSequence, text);
      if (match.found) return answer.content.slice(match.start, match.end);
    }
    failedQuotes.push({ topicId, pointId, answerSequence, text });
    return null;
  }

  const topics = result.topics.map(topic => ({
    ...topic,
    points: topic.points.map(point => ({
      ...point,
      evidence: point.evidence.flatMap(({ answerSequence, text }) => {
        const verified = verifiedText(topic.topicId, answerSequence, text, point.pointId);
        return verified === null ? [] : [{ answerSequence, text: verified }];
      }),
    })),
    wrongStatements: topic.wrongStatements.flatMap(statement => {
      const quote = verifiedText(topic.topicId, statement.answerSequence, statement.quote);
      return quote === null ? [] : [{ ...statement, quote }];
    }),
  }));
  return { result: { ...result, topics }, failedQuotes };
}

function usedBatchStt({ role, timing }: Message) {
  return role === "USER" && timing !== null && typeof timing === "object"
    && "batchSttFallback" in timing && timing.batchSttFallback === true;
}

export function markAttempt({ ai, db, model, now }: MarkAttemptDeps) {
  return async ({ attemptId, generation }: MarkAttemptInput): Promise<"ready" | "skipped"> => {
    const attempt = await db.assignmentInterviewAttempt.findUnique({ where: { id: attemptId }, select: attemptSelect });
    const evaluation = attempt?.evaluation;
    if (!attempt || !evaluation || evaluation.status !== "PROCESSING"
      || (generation !== undefined && generation !== evaluation.generation)) return "skipped";
    if (attempt.status !== "COMPLETED" && attempt.status !== "TECHNICAL_FAILURE") {
      throw new Error("Only finished interview attempts can be marked.");
    }

    const guide = readGuide(attempt.assignmentSnapshot);
    const messages = attempt.messages.filter(({ role, timing }) => {
      if (role !== "USER" || timing === null || typeof timing !== "object" || !("intent" in timing)) return true;
      const intent = turnIntentSchema.safeParse(timing.intent).data;
      return intent === undefined || intent === "answer";
    });
    const topicIdsInQuestions = new Set(messages.filter(isExaminerQuestion).map(message => message.topicId));
    const askedTopics = guide.topics.filter(topic => topicIdsInQuestions.has(topic.id));
    const askedTopicIds = askedTopics.map(topic => topic.id);
    const transcript = messages.map(({ sequence, role, content, topicId, move }) => ({ sequence, role, content, topicId, move }));
    const promptInput = { guide, askedTopicIds, transcript };

    async function requestMarking(repair?: MarkingRepair) {
      const response = await ai.responses.create({
        ...buildMarkingPrompt(promptInput, repair),
        model,
        reasoning: { effort: "medium" },
        text: { format: outputFormat },
      }, { timeout: MARKING_TIMEOUT_MS, maxRetries: 0 });
      return readMarking(response, askedTopics, messages);
    }

    const firstResult = await requestMarking();
    if (!firstResult) throw new Error("The marking model returned an invalid result.");
    let verified = verifyMarkingQuotes(firstResult, messages);
    if (verified.failedQuotes.length > 0) {
      const repaired = await requestMarking({ previousResult: firstResult, failedQuotes: verified.failedQuotes });
      if (repaired) verified = verifyMarkingQuotes(repaired, messages);
    }

    // The student could not go on, so it is marked like a technical failure: only on what was asked.
    const connectionLost = attempt.failureCode === CONNECTION_LOST;
    const result = withUnaskedPoints(verified.result, attempt.messages, connectionLost);
    const faultTopicIds = faultTopics(attempt.messages);
    const { score, scoreStatus } = scoreAttempt({
      guide, markedTopics: result.topics, askedTopicIds, endedBy: connectionLost ? "TECHNICAL_FAILURE" : attempt.status, faultTopicIds,
    });
    const reviewReasons: string[] = [];
    if (verified.failedQuotes.length > 0) reviewReasons.push("unverified_quote");
    if (result.topics.some(topic => topic.confidence === "low")) reviewReasons.push("low_confidence");
    if (messages.some(usedBatchStt)) reviewReasons.push("batch_stt_fallback");
    if (faultTopicIds.length > 0) reviewReasons.push("interviewer_fault");
    if (connectionLost) reviewReasons.push("connection_lost");

    const updated = await db.interviewEvaluation.updateMany({
      where: { attemptId, generation: evaluation.generation, status: "PROCESSING", processingLeaseUntil: evaluation.processingLeaseUntil },
      data: {
        result,
        aiScore: score,
        scoreStatus,
        needsReview: reviewReasons.length > 0,
        reviewReasons,
        model,
        promptVersion: MARKING_PROMPT_VERSION,
        status: "READY",
        evaluatedAt: now(),
        processingLeaseUntil: null,
        failureCode: null,
        failureReason: null,
      },
    });
    return updated.count === 1 ? "ready" : "skipped";
  };
}
