import type { ExaminerGender, ExaminerLanguageMode, PhraseFamily, SpokenLanguage } from "../audio/phrases.js";
import { createVoiceOutput, type PlaybackOnset, type SpeechAhead, type VoiceOutputDeps, type VoiceOutputFrame } from "../audio/voiceOutput.js";
import {
  readAnswerDetails, readQuestionDetails,
  type AnswerDetails, type AnswerEnding, type PointUpdate, type QuestionDetails, type ReplyFailure, type SimplerStep,
} from "../contracts/coverage.js";
import {
  liveMoveSchema, liveVerdictSchema, turnIntentSchema,
  type LiveExaminerAction, type LiveMove, type LiveVerdict, type TurnIntent,
} from "../contracts/liveTurn.js";
import type { Topic, TopicGuide } from "../contracts/topicGuide.js";
import type { GuideSpeechScript } from "../guide/guidePrompt.js";
import type { CompletionReason } from "../jobs/completeAttempt.js";
import { summarizeTopic } from "./coverage.js";
import { createEndpoint, createSoundDetector, type Endpoint, type EndpointWaits } from "./endpoint.js";
import { speaksLanguage, type Exchange } from "./examinerPrompt.js";
import type { ExaminerRun, ExaminerTurn, RunDecision } from "./examinerTurn.js";
import type { InterviewRecorder } from "../recording/recorder.js";
import { toReadableText } from "./hindiScript.js";
import { closingNoticeStartSec, interviewBudget } from "./interviewBudget.js";
import { offlineAllowance, runningMs, type Disconnection } from "./offlineTime.js";
import type * as interviewPolicy from "./policy.js";
import { createPreparedQuestions } from "./preparedQuestions.js";
import type { Simplify } from "./simplify.js";
import { canReuse } from "./speculativeJudge.js";
import { createTranscriptSession, type OpenContinuousTranscript } from "./transcriptSession.js";
import { matchTurnIntent } from "./turnIntent.js";
import { angleFor, sceneFor, topicOrder, type VarietySeed } from "./variety.js";

// A long answer with many pauses should not pay for a new reply at each one.
const MAX_EARLY_STARTS = 2;

type EndReason = Exclude<CompletionReason, "abandoned">;
type State = "examiner" | "listening" | "thinking" | "closing" | "ended";
export type SessionFrame = VoiceOutputFrame
  | {
    type: "ready"; resumed: boolean; elapsedSec: number; topicIndex: number; topicCount: number;
    closingNotice: { startSec: number; softCloseSec: number };
    /** What the student has left if the connection drops now. */
    offline: { returnWithinSec: number; returnsLeft: number };
    /** How fast to play the examiner's voice. */
    speechRate?: number;
  }
  /** Also sent when the interview gets more time. Old tabs ignore the second field, but would stop at an unknown message. */
  | { type: "topic.progress"; topicIndex: number; closingNotice?: { startSec: number; softCloseSec: number } }
  | { type: "state"; value: State; action?: LiveExaminerAction }
  | { type: "question"; id: string; text: string; final: boolean }
  | { type: "caption"; text: string; final: boolean }
  | { type: "ended"; reason: "completed" | "left" | "time" | "failed" }
  | { type: "error"; code: string; message: string; retryable: boolean };

export type AnswerTiming = AnswerDetails & {
  speechEndAt: number;
  committedAt: number;
  judgeStartedAt?: number;
  firstTokenAt?: number;
  firstAudioSentAt?: number;
  audioPlayedAt?: number;
  firstPlayback?: PlaybackOnset;
  responsePlayback?: PlaybackOnset;
  speculative: boolean;
  fallbackUsed: boolean;
  intent?: Exclude<TurnIntent, "answer">;
  oneMinuteNotice?: true;
};

type MessageBase = { sequence: number; content: string; topicId: string | null };
export type SessionMessage = MessageBase & (
  | { role: "ASSISTANT"; kind: "OPENING" | "QUESTION" | "CLOSING"; move: LiveMove | "opening" | null; liveVerdict: null; timing?: QuestionDetails }
  | { role: "USER"; kind: "ANSWER"; move: LiveMove | null; liveVerdict: LiveVerdict | null; timing: AnswerTiming }
);
type NewMessage = SessionMessage extends infer Message ? Message extends SessionMessage ? Omit<Message, "sequence"> : never : never;

export type StoredSessionMessage = MessageBase & {
  role: "USER" | "ASSISTANT";
  move: string | null;
  kind: string;
  liveVerdict: string | null;
  timing?: unknown;
  createdAt: Date;
};

export type SessionContext = {
  attemptId: string;
  guide: TopicGuide;
  startedAt: Date;
  /** The clock stood still during these. */
  disconnections: readonly Disconnection[];
  resumed: boolean;
  sampleRate: number;
  messages: readonly StoredSessionMessage[];
  studentFirstName?: string;
  /** Gives each student their own mix of questions. Without it the topics keep the guide's order. */
  variety?: VarietySeed;
};

export type SessionDeps = {
  send(frame: SessionFrame): void;
  close(): void;
  voice: ReturnType<typeof createSessionVoiceOutput>;
  openTranscript: OpenContinuousTranscript;
  examine: ExaminerTurn;
  /** Puts a question the student did not understand in easier words. */
  simplify: Simplify;
  policy: typeof interviewPolicy;
  waits?: EndpointWaits;
  examinerLanguage?: ExaminerLanguageMode;
  examinerGender?: ExaminerGender;
  speechScript?: GuideSpeechScript;
  /** How fast the browser plays the examiner's voice. */
  speechRate?: number;
  append(message: SessionMessage): Promise<void>;
  complete(reason: EndReason): Promise<void>;
  /** The student was last heard at this moment. Null when the interview is over but could not be saved. */
  release(heardAt: Date | null): Promise<void>;
  now(): Date;
  schedule(callback: () => void, delayMs: number): () => void;
  logger: Pick<Console, "info" | "error">;
  /** Keeps the sound for the teacher. Without it nothing is recorded. */
  recorder?: Pick<InterviewRecorder, "student" | "startAnswer" | "answer" | "line">;
};

type Question = {
  sequence: number; topic: Topic; text: string; move: LiveMove | "opening"; clipKey?: string; details: QuestionDetails;
  /** A stored live line that passed its checks before it was first spoken. */
  checked?: boolean;
  /** Every wording of this question so far, the original first. Set once it has been made simpler. */
  wordings?: readonly string[];
};
type NewQuestion = Omit<Question, "sequence">;
type Decision = interviewPolicy.TurnDecision;

type Deferred<T> = { promise: Promise<T>; resolve(value: T): void };

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  return { promise: new Promise<T>(done => { resolve = done; }), resolve };
}

/** The examiner's answer to one turn. It is dropped whole when the student goes on talking before it is heard. */
type Reply = {
  run?: ExaminerRun;
  ahead?: SpeechAhead;
  stream?: ReturnType<SessionDeps["voice"]["startStream"]>;
  failure?: ReplyFailure;
  gap?: string;
  updates: Deferred<PointUpdate[] | null>;
  /** Undefined until the point updates arrive. */
  arrived?: PointUpdate[] | null;
  applied?: boolean;
  /** Ends the pending question row when the reply is cut short. */
  settle?: () => void;
};

type Turn = {
  question: Question;
  endpoint: Endpoint;
  /** Readable text of the whole answer. */
  text: string;
  caption: string;
  timing: AnswerTiming;
  ended: boolean;
  earlyStarts: number;
  early?: { text: string; run: ExaminerRun; ahead: SpeechAhead };
  reply?: Reply;
  /** The final transcript. Set once the student's turn is over for good. */
  heard?: Promise<{ text: string; lost: boolean }>;
  prefaceIds: string[];
  /** Whether the question was a follow-up. */
  followUp: boolean;
  /** Set once the examiner has started to answer. */
  outcome?: { verdict: LiveVerdict | null; move: LiveMove | null };
  saved: boolean;
};

// Give the existing voice queue a session-local clip for verbatim repeats of a streamed question.
export function createSessionVoiceOutput(deps: VoiceOutputDeps) {
  const clips = new Map(deps.clips);
  let incoming: { id: string; chunks: Buffer[] } | undefined;
  let delivered: { id: string; audio: Buffer } | undefined;
  let retained: string | undefined;
  const voice = createVoiceOutput({ ...deps, clips, send(frame) {
    if (Buffer.isBuffer(frame)) incoming?.chunks.push(frame);
    else if (frame.type === "audio.start") {
      incoming = frame.kind === "stream" ? { id: frame.audioId, chunks: [] } : undefined;
    } else if (incoming?.id === frame.audioId) {
      delivered = { id: incoming.id, audio: Buffer.concat(incoming.chunks) };
      incoming = undefined;
    }
    return deps.send(frame);
  } });
  return {
    ...voice,
    hasClip: (key: string) => Boolean(clips.get(key)?.length),
    retainQuestion(audioId: string) {
      if (delivered?.id !== audioId || !delivered.audio.length) return undefined;
      if (retained) clips.delete(retained);
      retained = `question_audio:${audioId}`;
      clips.set(retained, delivered.audio);
      return retained;
    },
  };
}

function transcriptLanguage(text: string): SpokenLanguage | undefined {
  if (/\p{Script=Arabic}/u.test(text) || /\b(?:aap|apni|mujhe|maine|mera|agar|hai|hain|tha|thi|nahi|nahin|pata|sawal|jawab|kya|kyun|kaise|karna|karein|karte|karunga|hoga|phir|dobara|samajh|sochne|agla|theek|chahiye|wala)\b/iu.test(text)) return "ur";
  if (/\p{L}/u.test(text)) return "en";
}

function processReply(text: string): "process_language" | "process_time" | undefined {
  if (/\b(?:answer|speak|use|in|bol|jawab)\b.*\b(?:english|urdu|zabaan|zaban|angrezi)\b|\b(?:english|urdu|angrezi)\b.*\b(?:mein|answer|okay|ok)\b|انگریزی|اردو|زبان/iu.test(text)) return "process_language";
  if (/\b(?:how (?:much|long)|time left|time remaining)\b.*\b(?:time|left|remaining|have)|\b(?:time|minutes?) (?:left|remaining)\b|\b(?:waqt|baaqi|baqi)\b|وقت|منٹ|باقی/iu.test(text)) return "process_time";
}

function examinerRow(kind: "OPENING" | "QUESTION" | "CLOSING", content: string, question?: NewQuestion) {
  return {
    role: "ASSISTANT", kind, content, topicId: question?.topic.id ?? null,
    move: question?.move ?? (kind === "OPENING" ? "opening" : null), liveVerdict: null,
    ...(question && { timing: question.details }),
  } satisfies NewMessage;
}

const isReplyFault = (failure: ReplyFailure | undefined) => failure === "timeout" || failure === "provider" || failure === "decision";
const leavesTopic = (move: LiveMove | null) => move === "next_topic" || move === "close";

export function createSession(context: SessionContext, deps: SessionDeps) {
  const { attemptId, guide, startedAt, disconnections, resumed, messages, sampleRate, studentFirstName } = context;
  const variety = context.variety ?? { seed: attemptId, round: 0 };
  const { voice, send, now, schedule, policy, recorder, examinerLanguage = "english", speechScript = "roman", examinerGender = "neutral" } = deps;
  const topics = new Map(guide.topics.map(topic => [topic.id, topic]));
  const prepared = createPreparedQuestions({ hasClip: voice.hasClip, speechScript, variety });
  const exchanges = new Map<string, Exchange[]>();
  const asked = new Set<string>();
  const startMs = startedAt.getTime();
  /** Everything the examiner asked, newest last. */
  const askedLines: string[] = [];
  let interview = policy.initialState(guide, interviewBudget(guide), context.variety && topicOrder(guide, variety));
  if (examinerLanguage === "english") interview = { ...interview, language: "en" };
  const stopped = new AbortController();
  const hearsSound = createSoundDetector();
  const transcript = createTranscriptSession({
    onPartial(text, probability) {
      const turn = openTurn();
      if (!turn) return;
      turn.endpoint.partial(text, probability);
      showCaption(turn);
    },
    onUnavailable(reason) {
      if (closingAudio) return; // Every answer is in already.
      if (reason === "provider_quota_exceeded") fail("LISTENING_OUT_OF_CREDITS", "The speech service has run out of credits.");
      else fail("LISTENING_UNAVAILABLE", "The speech service is not working right now.");
    },
  }, { sampleRate, open: deps.openTranscript, now, schedule, logger: deps.logger });
  let announcedTopicIndex = 1;
  let nextSequence = 1;
  let greeted = false;
  let unanswered: Question | undefined;
  /** The latest answer, also while the examiner is replying to it. */
  let current: Turn | undefined;
  /** Point updates from the previous answer that are still on their way. */
  let pending: { turn: Turn; updates: Promise<unknown> } | undefined;
  let lostAnswers = 0;
  let phase: State | undefined;
  let phaseAction: LiveExaminerAction | undefined;
  let cancelHardClose: (() => void) | undefined;
  let cancelSoftClose: (() => void) | undefined;
  let cancelMoreTime: (() => void) | undefined;
  let closingAudio: string | undefined;
  /** Set while the examiner says goodbye. Saves the last line and ends the interview. */
  let conclude: (() => void) | undefined;
  let writes = Promise.resolve();
  let writeFailed = false;
  let finish: Promise<void> | undefined;
  let disconnection: Promise<void> | undefined;
  let disconnected = false;
  let started = false;

  const ms = () => now().getTime();
  const secondsIn = (at: number) => Math.floor(runningMs(startMs, disconnections, at) / 1_000);
  const elapsedSec = () => secondsIn(ms());
  const untilSec = (second: number) => second * 1_000 - runningMs(startMs, disconnections, ms());
  const alive = () => !disconnected && !finish;
  /** The answer the student can still add to. */
  const openTurn = () => alive() && !closingAudio && current && !current.heard ? current : undefined;
  const detectedLanguage = (text: string) => examinerLanguage === "english" ? "en" : transcriptLanguage(text);

  function noteAsked(text: string) {
    asked.add(text);
    askedLines.push(text);
  }

  function remember(question: Question, answer: string) {
    const exchange = { question: question.text, answer };
    exchanges.set(question.topic.id, [...exchanges.get(question.topic.id) ?? [], exchange]);
  }

  // After a reconnect, go through the stored messages with the same rules to get back to the same point.
  for (const message of messages) {
    nextSequence = message.sequence + 1;
    if (message.kind === "OPENING") greeted = true;
    const topic = message.topicId === null ? undefined : topics.get(message.topicId);
    if (!topic) continue;
    const move = liveMoveSchema.safeParse(message.move).data;
    if (message.kind === "QUESTION") {
      const details = readQuestionDetails(message.timing);
      interview = policy.recordQuestion(interview, topic.id, details, secondsIn(message.createdAt.getTime()));
      noteAsked(message.content);
      const wordings = details.simplified && unanswered ? [...unanswered.wordings ?? [unanswered.text], message.content] : undefined;
      unanswered = {
        sequence: message.sequence, topic, text: message.content, move: move ?? "opening",
        details: { source: "live", ...details }, checked: details.source !== undefined, wordings,
      };
    } else if (message.kind === "ANSWER" && unanswered?.topic.id === topic.id) {
      const timing = message.timing as Partial<AnswerTiming> | null | undefined;
      const intent = turnIntentSchema.safeParse(timing?.intent).data ?? "answer";
      const text = toReadableText(message.content);
      const details = readAnswerDetails(timing);
      interview = policy.replayAnswer(interview, topic.id, {
        intent, details, judged: !isReplyFault(details.replyFailure), leftTopic: leavesTopic(move ?? null),
        processQuestion: Boolean(processReply(text)),
        elapsedSec: secondsIn(typeof timing?.committedAt === "number" ? timing.committedAt : message.createdAt.getTime()),
      });
      interview = {
        ...interview, language: detectedLanguage(text) ?? interview.language,
        oneMinuteNoticeGiven: interview.oneMinuteNoticeGiven || timing?.oneMinuteNotice === true,
      };
      if (intent === "answer" || intent === "dont_know") remember(unanswered, text);
      if (intent === "answer" || leavesTopic(move ?? null)) unanswered = undefined;
    }
  }

  function setState(value: State, action?: LiveExaminerAction) {
    if (phase === value && phaseAction === action) return;
    phase = value;
    phaseAction = action;
    send({ type: "state", value, ...(action && { action }) });
  }

  function append(message: NewMessage | Promise<NewMessage>) {
    const sequence = nextSequence++;
    writes = writes.then(async () => {
      const resolved = await message;
      if (!writeFailed) await deps.append({ sequence, ...resolved });
    }).catch(() => {
      writeFailed = true;
      fail("TRANSCRIPT_WRITE_FAILED");
    });
  }

  function showQuestion(question: Question, final = true) {
    send({ type: "question", id: `question-${question.sequence}`, text: question.text, final });
  }

  function playPhrase(family: PhraseFamily, language = interview.language) {
    const { text, key } = voice.nextPhrase(family, language);
    return { text, audioId: voice.playClip(key) };
  }

  /** Play a short line before the main reply. */
  function preface(turn: Turn, family: PhraseFamily, language?: SpokenLanguage) {
    turn.prefaceIds.push(playPhrase(family, language).audioId);
  }

  // --- Listening ---

  function listenFor(turn: Turn, options: { extraMs?: number; spoken?: string } = {}): Endpoint {
    const isOpen = () => openTurn() === turn;
    return createEndpoint({
      onEnded(ending, waitMs) { if (isOpen()) void answerEnded(turn, ending, waitMs); },
      onNoAnswer() { if (isOpen()) void answerEnded(turn, "silence", 0); },
      onResumed() {
        if (!isOpen()) return;
        cancelReply(turn);
        turn.ended = false;
        setState("listening");
      },
      onPause() { if (isOpen()) startEarly(turn); },
      onPrompt() {
        if (!isOpen()) return;
        setState("examiner");
        const { audioId } = playPhrase("gentle_prompt");
        void voice.waitPlayed(audioId).then(() => { if (isOpen() && !turn.ended) setState("listening"); });
      },
      onStuck() { deps.logger.error("Viva transcription is not keeping up", { attemptId }); },
    }, { now, schedule, waits: deps.waits, ...options });
  }

  function listen(question: Question, { extraMs, action }: { extraMs?: number; action?: LiveExaminerAction } = {}) {
    if (!alive() || closingAudio) return;
    const turn = {
      question, text: "", caption: "", ended: false, earlyStarts: 0, prefaceIds: [], saved: false,
      followUp: policy.answeringFollowUp(interview, question.topic.id),
      timing: { speechEndAt: 0, committedAt: 0, speculative: false, fallbackUsed: false },
    } as Omit<Turn, "endpoint"> as Turn;
    turn.endpoint = listenFor(turn, { extraMs });
    current = turn;
    transcript.startAnswer();
    recorder?.startAnswer();
    setState("listening", action);
  }

  function waitToListen(question: Question, audioId: string) {
    void voice.waitPlayed(audioId).then(() => {
      if (!alive() || closingAudio) return;
      if (voice.getTiming(audioId)?.firstAudioSentAt === undefined) return fail("QUESTION_AUDIO_UNAVAILABLE");
      listen(question);
    });
  }

  function showCaption(turn: Turn, final = false) {
    const text = final ? turn.text : toReadableText(turn.endpoint.text());
    if (!final && (!text || text === turn.caption)) return;
    turn.caption = text;
    send({ type: "caption", text, final });
  }

  function binary(frame: Buffer) {
    const turn = openTurn();
    if (!turn || !frame.length || frame.length % 2 !== 0) return;
    if (hearsSound(frame)) turn.endpoint.sound();
    recorder?.student(frame);
    if (!transcript.audio(frame) && !turn.ended) void answerEnded(turn, "maximum", 0);
  }

  /** The student's turn is over for good: nothing can be added to this answer any more. */
  function closeAnswer(turn: Turn) {
    if (turn.heard) return turn.heard;
    turn.endpoint.close();
    turn.heard = transcript.finishAnswer(turn.endpoint.text());
    return turn.heard;
  }

  async function answerEnded(turn: Turn, endedBy: AnswerEnding, waitMs: number) {
    const at = ms();
    turn.ended = true;
    Object.assign(turn.timing, { endedBy, waitMs, committedAt: at, speechEndAt: at - waitMs });
    setState("thinking");
    const saidNothing = endedBy === "silence" && waitMs === 0;
    // "Manual" can come before the last words are transcribed, and sound without words may still be on its way.
    if (endedBy === "manual" || turn.endpoint.bySound()) {
      const { text, lost } = await closeAnswer(turn);
      if (!alive() || closingAudio || current !== turn) return;
      turn.text = toReadableText(text);
      // Ask for a lost answer again once. Going on after that would mark the student down for answers nobody heard.
      if (lost && !turn.text && ++lostAnswers > 1) return fail("LISTENING_UNAVAILABLE", "The speech service is not working right now.");
    } else turn.text = toReadableText(turn.endpoint.text());
    if (turn.text) lostAnswers = 0;
    showCaption(turn, true);
    reply(turn, saidNothing && !turn.text ? "dont_know" : undefined);
  }

  // --- Replying ---

  function decide(turn: Turn, intent: TurnIntent, result?: interviewPolicy.AnswerResult): Decision {
    return policy.decideTurn(interview, {
      topicId: turn.question.topic.id, intent, result, elapsedSec: elapsedSec(),
      detectedLanguage: detectedLanguage(turn.text), processQuestion: Boolean(processReply(turn.text)),
    });
  }

  /** What any model call needs to know about the conversation. */
  function conversation({ topic, text: currentQuestion }: Question, latestAnswer: string) {
    return {
      topic, currentQuestion, latestAnswer, exchanges: exchanges.get(topic.id) ?? [],
      points: interview.topics[topic.id].record.points,
      earlierTopics: interview.topicOrder.filter(id => id !== topic.id)
        .flatMap(id => summarizeTopic(topics.get(id)!, interview.topics[id].record) ?? []),
      scene: sceneFor(variety, topic.id),
      outputLanguage: detectedLanguage(latestAnswer) ?? interview.language, speechScript, examinerGender,
    };
  }

  function examine({ question }: Turn, latestAnswer: string): ExaminerRun {
    const topicId = question.topic.id;
    const elapsed = elapsedSec();
    return deps.examine({
      ...conversation(question, latestAnswer), ...policy.planReply(interview, topicId, elapsed),
      revisiting: interview.revisiting, secondsLeft: Math.max(0, interview.budget.softCloseSec - elapsed),
      recentLines: askedLines.slice(-2), angle: angleFor(variety, topicId, interview.topics[topicId].questionsAsked),
    });
  }

  /** Begin the reply in a pause, so it is ready if the answer turns out to be finished. */
  function startEarly(turn: Turn) {
    const text = toReadableText(turn.endpoint.text());
    if (pending || matchTurnIntent(text) || (turn.early && canReuse(turn.early.text, text))) return;
    if (turn.earlyStarts >= MAX_EARLY_STARTS) return;
    dropEarly(turn);
    const run = examine(turn, text);
    // The voice needs about as long as the model, so it starts in the pause too. Nothing is played until the answer is over.
    const ahead = voice.prepareSpeech();
    ahead.open();
    run.onDecision(({ speaks }) => { if (!speaks) ahead.cancel(); });
    // The question's text has to reach the screen and the record before its sound.
    run.onSpeech(text => queueMicrotask(() => ahead.pushText(text)));
    run.onReply(() => queueMicrotask(ahead.finish));
    turn.early = { text, run, ahead };
    turn.earlyStarts++;
  }

  function dropEarly(turn: Turn) {
    turn.early?.run.cancel();
    turn.early?.ahead.cancel();
    turn.early = undefined;
  }

  function cancelReply(turn: Turn) {
    dropEarly(turn);
    const reply = turn.reply;
    if (!reply) return;
    turn.reply = undefined;
    reply.run?.cancel();
    reply.ahead?.cancel();
    reply.stream?.cancel();
    reply.updates.resolve(null);
    reply.settle?.();
  }

  function reply(turn: Turn, explicitIntent?: TurnIntent) {
    // Common requests are known at once. Everything else is for the model, which decides by meaning and in any language.
    const matched = explicitIntent ?? matchTurnIntent(turn.text);
    if (matched) return respond(turn, matched);

    const mine: Reply = { updates: deferred() };
    turn.reply = mine;
    const live = () => alive() && !closingAudio && turn.reply === mine;
    if (pending) {
      void pending.updates.then(() => { if (live()) reply(turn, explicitIntent); });
      return;
    }
    const early = turn.early && canReuse(turn.early.text, turn.text) ? turn.early : undefined;
    if (early) turn.early = undefined;
    else dropEarly(turn);
    const reusable = early !== undefined;
    const run = early?.run ?? examine(turn, turn.text);
    mine.ahead = early?.ahead;
    mine.run = run;
    turn.timing.speculative = reusable;
    turn.timing.judgeStartedAt = run.timing.startedAt;
    turn.timing.fallbackUsed = false;

    let decision: RunDecision | undefined;
    const judged = (updates?: PointUpdate[]) => decide(turn, "answer", {
      verdict: decision?.verdict ?? null, move: decision?.move ?? null, targetPointId: decision?.targetPointId, updates,
    });

    run.onSlow(() => {
      if (!live() || turn.outcome) return;
      void closeAnswer(turn);
      setState("examiner");
      preface(turn, "holding");
    });
    run.onDecision(made => {
      if (!live()) return;
      decision = made;
      mine.gap = made.gap || undefined;
      if (made.intent !== "answer") respond(turn, made.intent);
      else if (made.speaks) {
        const chosen = judged();
        // Time can run out between planning the reply and hearing the decision. Then only the judgement counts.
        if ("step" in chosen && chosen.step.kind === "follow_up") speak(turn, mine, run, chosen);
      }
    });
    run.onReply(({ problem }) => {
      if (!live() || decision) return;
      mine.failure = problem;
      turn.timing.fallbackUsed = true;
      move(turn, judged(), "answer");
    });
    run.onUpdates(updates => {
      mine.arrived = updates;
      if (alive() && turn.outcome) applyUpdates(turn, mine);
      mine.updates.resolve(updates);
      // Nothing was spoken, so the next question depends on what this answer covered.
      if (live() && decision?.intent === "answer" && !turn.outcome && !mine.stream) {
        mine.applied = true;
        move(turn, judged(updates ?? undefined), "answer");
      }
    });
    run.markCommitted();
  }

  function applyUpdates(turn: Turn, reply: Reply) {
    if (!reply.arrived || reply.applied) return;
    reply.applied = true;
    interview = policy.recordUpdates(interview, turn.question.topic.id, reply.arrived, turn.followUp);
  }

  /** The examiner is about to be heard. From here on the answer is final and the decision counts. */
  function accept(turn: Turn, decision: Decision, intent: TurnIntent) {
    void closeAnswer(turn);
    // A prepared line that turned out not to be needed.
    turn.reply?.ahead?.cancel();
    interview = decision.state;
    const { timing } = turn;
    if (intent !== "answer") timing.intent = intent;
    if (intent === "answer" || intent === "dont_know") remember(turn.question, turn.text || "(no answer)");
    if (decision.topicEnd) timing.topicEnd = decision.topicEnd;
    if (interview.extended) timing.extended = true;
    turn.outcome = decision.action === "judge_answer" ? { verdict: decision.verdict, move: decision.move }
      : { verdict: null, move: decision.action === "reassure_next" ? "next_topic" : decision.action === "close" ? "close" : null };
    if (intent === "answer" && turn.reply) applyUpdates(turn, turn.reply);
    if (decision.one_minute_notice) {
      timing.oneMinuteNotice = true;
      preface(turn, "one_minute", decision.language);
    }
  }

  /** Write the answer once the examiner's reply has been heard. */
  function save(turn: Turn, audioId?: string) {
    if (turn.saved) return;
    turn.saved = true;
    const { question, timing, reply, outcome = { verdict: null, move: null } } = turn;
    if (reply?.run?.timing.firstTokenAt !== undefined) timing.firstTokenAt = reply.run.timing.firstTokenAt;
    if (reply && reply.arrived === undefined && reply.run) {
      const waiting = { turn, updates: reply.updates.promise };
      pending = waiting;
      void waiting.updates.then(() => { if (pending === waiting) pending = undefined; });
    }
    // A button press is a line of its own while the answer goes on.
    if (turn === current) recorder?.answer(nextSequence);
    append((async () => {
      const [{ text }, updates, playedAt] = await Promise.all([
        turn.heard ?? { text: "" }, reply?.updates.promise, audioId ? voice.waitPlayed(audioId) : undefined,
      ]);
      const output = audioId ? voice.getTiming(audioId) : undefined;
      if (playedAt !== undefined) timing.audioPlayedAt = playedAt;
      if (output?.firstAudioSentAt !== undefined) timing.firstAudioSentAt = output.firstAudioSentAt;
      timing.fallbackUsed ||= output?.fallbackUsed ?? false;
      const firstOnset = [...turn.prefaceIds, audioId].map(voice.getOnset).find(Boolean);
      const responseOnset = voice.getOnset(audioId);
      if (responseOnset) timing.responsePlayback = responseOnset;
      if (firstOnset) timing.firstPlayback = firstOnset;
      const failure = reply?.failure ?? (reply?.run && !timing.intent && !updates ? "updates" : undefined);
      if (failure) timing.replyFailure = failure;
      // The log is for timing problems. What the student said stays in the interview record.
      deps.logger.info(JSON.stringify({ event: "viva_turn", attemptId, topicId: question.topic.id, ...timing }));
      if (updates) timing.pointUpdates = updates;
      if (reply?.gap) timing.gap = reply.gap;
      return {
        role: "USER", kind: "ANSWER", content: text, topicId: question.topic.id, move: outcome.move, liveVerdict: outcome.verdict, timing,
      } as const;
    })());
  }

  /** Put a recorded question to the student. */
  function ask(next: NewQuestion, turn?: Turn) {
    if (!next.clipKey) return fail("QUESTION_AUDIO_UNAVAILABLE");
    interview = policy.recordQuestion(interview, next.topic.id, next.details, elapsedSec());
    noteAsked(next.text);
    const question: Question = { ...next, sequence: nextSequence + Number(turn !== undefined && !turn.saved) };
    showQuestion(question);
    const audioId = voice.playClip(next.clipKey);
    recorder?.line(question.sequence, audioId);
    if (turn) save(turn, audioId);
    append(examinerRow("QUESTION", question.text, question));
    waitToListen(question, audioId);
  }

  function aboutPoint(topic: Topic, targetPointId: string | undefined, language: SpokenLanguage,
    { previous, revisit }: { previous?: Question; revisit: boolean }): NewQuestion | undefined {
    const details = { ...(targetPointId && { targetPointId }), ...(revisit && { revisit: true as const }) };
    const choice = prepared.about(topic, targetPointId, language, asked);
    if (choice) return { topic, text: choice.text, clipKey: choice.clipKey, move: choice.move, details: { ...details, source: choice.source } };
    // Nothing new is recorded for this point, so ask the latest question again. It counts, so this cannot go on for ever.
    const last = previous?.clipKey ? previous : prepared.opener(topic, language);
    return last?.clipKey ? { topic, text: last.text, clipKey: last.clipKey, move: "ask_why", details: { ...details, source: "prepared" } } : undefined;
  }

  /** Go to the step the policy chose, using recorded questions. */
  function advance(step: interviewPolicy.InterviewStep, turn?: Turn) {
    const { language } = interview;
    if (step.kind === "close") {
      const closing = beginClosing("completed");
      if (turn) save(turn, closing.audioId);
      return closing.finish();
    }
    const topic = topics.get(step.topicId)!;
    let question: NewQuestion | undefined;
    if (step.kind === "open_topic") {
      const opener = prepared.opener(topic, language);
      question = opener && { topic, ...opener, move: "opening", details: { source: "opener" } };
    } else {
      question = aboutPoint(topic, step.targetPointId, language, {
        previous: step.kind === "follow_up" ? turn?.question : undefined,
        revisit: step.kind === "revisit" || interview.revisiting,
      });
    }
    if (!question) {
      if (turn) save(turn);
      return fail("QUESTION_AUDIO_UNAVAILABLE");
    }
    const topicIndex = interview.topicOrder.indexOf(topic.id) + 1;
    // Going back to an earlier topic does not undo the student's progress.
    if (topicIndex > announcedTopicIndex) {
      announcedTopicIndex = topicIndex;
      send({ type: "topic.progress", topicIndex });
    }
    ask(question, turn);
  }

  /**
   * Asking an old question again word for word would not show anything, so leave the topic when nothing new is left to ask.
   * Only a technical failure in a first visit repeats the question, because then the student's answer was not judged.
   */
  function withNewQuestion(decision: Decision, failed: boolean): Decision {
    while ("step" in decision) {
      const { step, state, language } = decision;
      if (step.kind !== "revisit" && (step.kind !== "follow_up" || (failed && !state.revisiting))) break;
      if (prepared.about(topics.get(step.topicId)!, step.targetPointId, language, asked)) break;
      decision = policy.skipVisit(decision, step.topicId);
    }
    return decision;
  }

  /** Apply a decision that has no live line to speak. */
  function move(turn: Turn, planned: Decision, intent: TurnIntent) {
    const decision = withNewQuestion(planned, turn.reply?.failure !== undefined);
    if (!("step" in decision)) return;
    accept(turn, decision, intent);
    setState("examiner", decision.action === "reassure_next" ? decision.action : undefined);
    const gaveUp = intent === "clarify_request" && decision.step.kind !== "close";
    if (gaveUp) preface(turn, "move_on", decision.language);
    else if (decision.step.kind === "open_topic") preface(turn, "transition", decision.language);
    if (decision.step.kind === "revisit") preface(turn, "revisit", decision.language);
    advance(decision.step, turn);
  }

  /** Speak the model's own line as it arrives. */
  function speak(turn: Turn, reply: Reply, run: ExaminerRun, decision: Decision) {
    const { topic } = turn.question;
    const live = () => alive() && !closingAudio && turn.reply === reply;
    const targetPointId = "step" in decision && decision.step.kind === "follow_up" ? decision.step.targetPointId : undefined;
    const fallback = aboutPoint(topic, targetPointId, decision.language, { previous: turn.question, revisit: interview.revisiting });
    const question: Question = {
      sequence: 0, topic, text: "", move: decision.action === "judge_answer" ? decision.move : turn.question.move,
      details: { ...(targetPointId && { targetPointId }), source: "live", ...(interview.revisiting && { revisit: true }) },
    };
    const written = deferred<void>();
    let complete = false;

    function usePrepared(text: string) {
      complete = true;
      turn.timing.fallbackUsed = true;
      question.text = text;
      question.clipKey = fallback?.clipKey;
      if (fallback) {
        question.move = fallback.move;
        question.details.source = fallback.details.source;
      }
    }

    // Until the first sound the student can still go on, so nothing is recorded before it.
    const begin = (audioId: string) => {
      if (!live() || turn.outcome) return;
      const source = voice.getTiming(audioId)?.fallbackSource;
      if (source && fallback) usePrepared(fallback.text);
      setState("examiner");
      accept(turn, decision, "answer");
      interview = policy.recordQuestion(interview, topic.id, question.details, elapsedSec());
      save(turn, audioId);
      question.sequence = nextSequence;
      recorder?.line(question.sequence, audioId);
      showQuestion(question, complete);
      reply.settle = written.resolve;
      append(written.promise.then(() => examinerRow("QUESTION", question.text, question)));
    };

    const done = (audioId: string) => {
      noteAsked(question.text);
      showQuestion(question);
      written.resolve();
      waitToListen(question, audioId);
    };
    // The first words can already be waiting as speech, so their text has to be known before the stream starts.
    const waiting: string[] = [];
    let push = (text: string) => { waiting.push(text); };
    run.onSpeech(chunk => {
      if (!live() || complete) return;
      question.text = question.text ? `${question.text} ${chunk}` : chunk;
      if (turn.saved) showQuestion(question, false);
      push(chunk);
    });
    const { ahead } = reply;
    reply.ahead = undefined;
    const stream = voice.startStream({ currentClipKey: fallback?.clipKey, onStart: begin, ahead });
    reply.stream = stream;
    push = stream.pushText;
    waiting.forEach(push);
    run.onReply(({ line, problem }) => {
      if (!live()) return;
      if (problem) reply.failure = problem;
      if (problem && !line && !complete) {
        stream.cancel();
        reply.stream = undefined;
        turn.timing.fallbackUsed = true;
        return move(turn, decision, "answer");
      }
      if (problem && !complete) {
        // The opening clause is already being spoken, so finish the thought with a recorded question.
        begin(stream.audioId);
        void stream.finish();
        if (!fallback?.clipKey) return fail("QUESTION_AUDIO_UNAVAILABLE");
        usePrepared(`${question.text} ${fallback.text}`);
        const rest = voice.playClip(fallback.clipKey);
        recorder?.line(question.sequence, rest);
        return done(rest);
      }
      complete = true;
      void stream.finish().then(timing => {
        if (!live()) return;
        if (timing.firstAudioSentAt === undefined) {
          // Speech failed and there was no recording to take its place.
          reply.failure ??= "provider";
          return move(turn, decision, "answer");
        }
        if (!timing.fallbackUsed) question.clipKey = voice.retainQuestion(stream.audioId);
        done(stream.audioId);
      });
    });
  }

  /** Answer anything that is not an attempt at the question. */
  function respond(turn: Turn, intent: TurnIntent) {
    const decision = decide(turn, intent);
    const failure = turn.reply?.failure;
    cancelReply(turn);
    if (failure) turn.timing.replyFailure = failure;
    if ("step" in decision) return move(turn, decision, intent);
    accept(turn, decision, intent);
    const { question } = turn;
    const { action, language } = decision;
    setState("examiner", action);
    if (decision.action === "rephrase") return makeSimpler(turn, decision.simplerStep, language);
    if (action === "easier") {
      const easier = prepared.easier(question.topic, language);
      if (easier) {
        preface(turn, "reassurance", language);
        const { targetPointId, revisit } = question.details;
        return ask({
          topic: question.topic, ...easier, move: "step_down",
          details: { ...(targetPointId && { targetPointId }), ...(revisit && { revisit }), source: "easier" },
        }, turn);
      }
      turn.timing.fallbackUsed = true;
    }
    if (action === "grant_time" || action === "ask_again") {
      const { audioId } = playPhrase(action === "grant_time" ? "think_time" : "ask_again", language);
      save(turn, audioId);
      const extraMs = action === "grant_time" && decision.silenceWindowSec ? decision.silenceWindowSec * 1_000 : undefined;
      void voice.waitPlayed(audioId).then(() => listen(question, { extraMs, action: action === "grant_time" ? action : undefined }));
      return;
    }
    preface(turn, action === "decline_and_reask" ? "decline" : action === "process_reply" ? processReply(turn.text) ?? "decline" : "repeat", language);
    askAgain(turn);
  }

  function askAgain(turn: Turn) {
    const audioId = repeat(turn.question);
    save(turn, audioId);
    if (!audioId) return fail("QUESTION_AUDIO_UNAVAILABLE");
    waitToListen(turn.question, audioId);
  }

  /** The student did not understand. Ask the same question again in easier words, then with an example, then in small parts. */
  function makeSimpler(turn: Turn, step: SimplerStep, language: SpokenLanguage) {
    const { topic, details: { targetPointId, revisit }, move } = turn.question;
    const wordings = turn.question.wordings ?? [turn.question.text];
    const live = () => alive() && !closingAudio && current === turn;
    const writing = deps.simplify({ ...conversation(turn.question, turn.text), step, wordings, targetPointId }, stopped.signal);
    const ahead = voice.prepareSpeech();
    ahead.open();
    preface(turn, "simpler", language);

    void writing.then(written => {
      if (!live()) return ahead.cancel();
      const recorded = prepared.followUp(topic, targetPointId, language);
      const spare = recorded && !asked.has(recorded.text) ? recorded : undefined;
      const question: Question = {
        sequence: 0, topic, text: "text" in written ? written.text : "", move,
        details: { ...(targetPointId && { targetPointId }), ...(revisit && { revisit }), source: "repeat", simplified: step },
      };
      if (!("text" in written)) {
        ahead.cancel();
        turn.timing.fallbackUsed = true;
        turn.timing.replyFailure = written.problem;
        if (!spare) return askAgain(turn);
        return ask({ ...question, ...spare, wordings: [...wordings, spare.text] }, turn);
      }

      let used = false;
      const stream = voice.startStream({ currentClipKey: spare?.clipKey, ahead, onStart(audioId) {
        if (!live()) return;
        used = true;
        if (spare && voice.getTiming(audioId)?.fallbackSource) Object.assign(question, spare);
        question.wordings = [...wordings, question.text];
        interview = policy.recordQuestion(interview, topic.id, question.details, elapsedSec());
        noteAsked(question.text);
        save(turn, audioId);
        question.sequence = nextSequence;
        recorder?.line(question.sequence, audioId);
        showQuestion(question);
        append(examinerRow("QUESTION", question.text, question));
      } });
      ahead.pushText(written.text);
      ahead.finish();
      void stream.finish().then(timing => {
        if (!live()) return;
        if (!used) {
          turn.timing.fallbackUsed = true;
          return askAgain(turn);
        }
        if (!timing.fallbackUsed) question.clipKey = voice.retainQuestion(stream.audioId);
        waitToListen(question, stream.audioId);
      });
    });
  }

  function repeat(question: Question) {
    if (!question.clipKey) return undefined;
    showQuestion(question);
    return voice.playClip(question.clipKey);
  }

  /** A button press. What the student has already said stays part of the answer. */
  function control(intent: "repeat_request" | "think_time") {
    const turn = openTurn();
    if (!turn || (phase !== "listening" && phase !== "thinking")) return;
    cancelReply(turn);
    const decision = decide(turn, intent);
    const at = ms();
    Object.assign(turn.timing, { endedBy: "control", waitMs: 0, speechEndAt: at, committedAt: at });
    if ("step" in decision) {
      turn.text = toReadableText(turn.endpoint.text());
      return move(turn, decision, intent);
    }
    const { question } = turn;
    turn.endpoint.close();
    interview = decision.state;
    setState("examiner", decision.action);
    const request: Turn = { ...turn, text: "", prefaceIds: [], heard: Promise.resolve({ text: "", lost: false }), timing: { ...turn.timing, intent } };
    if (decision.one_minute_notice) {
      request.timing.oneMinuteNotice = true;
      preface(request, "one_minute", decision.language);
    }
    let audioId = playPhrase(intent === "think_time" ? "think_time" : "repeat", decision.language).audioId;
    if (intent === "repeat_request") {
      request.prefaceIds.push(audioId);
      audioId = repeat(question) ?? audioId;
    }
    save(request, audioId);
    // The answer keeps its transcript, so only the waiting starts again.
    turn.ended = false;
    void voice.waitPlayed(audioId).then(() => {
      if (openTurn() !== turn) return;
      turn.endpoint = listenFor(turn, {
        spoken: turn.endpoint.text(),
        extraMs: decision.action === "grant_time" && decision.silenceWindowSec ? decision.silenceWindowSec * 1_000 : 0,
      });
      setState("listening", decision.action === "grant_time" ? decision.action : undefined);
    });
  }

  // --- Starting and ending ---

  /** Keep what was said when the interview stops in the middle of a turn. */
  function saveInterrupted(turn: Turn, audioId?: string) {
    if (turn.saved) return cancelReply(turn);
    const failure = turn.ended ? "cancelled" : undefined;
    cancelReply(turn);
    const at = ms();
    if (!turn.ended) Object.assign(turn.timing, { speechEndAt: at, committedAt: at });
    if (failure) turn.timing.replyFailure = failure;
    if (audioId) turn.timing.topicEnd = "time";
    const intent = matchTurnIntent(turn.text || toReadableText(turn.endpoint.text()));
    if (intent && intent !== "answer") turn.timing.intent = intent;
    turn.timing.fallbackUsed = true;
    turn.outcome = { verdict: null, move: audioId ? "close" : null };
    void closeAnswer(turn);
    save(turn, audioId);
  }

  function cancelWork(keepUnfinished: boolean) {
    stopped.abort();
    cancelHardClose?.();
    cancelSoftClose?.();
    cancelMoreTime?.();
    if (pending) cancelReply(pending.turn);
    const turn = current;
    if (turn) {
      // After a lost connection the question is asked again, so half an answer would only be in the way.
      if (turn.saved || turn.ended || (keepUnfinished && turn.endpoint.text())) saveInterrupted(turn);
      else {
        cancelReply(turn);
        turn.endpoint.close();
      }
    }
    voice.cancelAll();
  }

  function end(reason: EndReason) {
    if (!alive()) return;
    cancelWork(true);
    // A failed append can call fail while the queue is draining. Never await from that callback.
    finish = (async () => {
      await writes;
      transcript.close();
      try {
        const outcome = writeFailed ? "technical_failure" : reason;
        await deps.complete(outcome);
        if (!disconnected) {
          setState("ended");
          send({ type: "ended", reason: outcome === "technical_failure" ? "failed" : outcome });
        }
      } catch {
        deps.logger.error("Viva attempt completion failed", { attemptId });
        await deps.release(null).catch(() => undefined);
        if (!disconnected) send({
          type: "error", code: "COMPLETION_FAILED", message: "The interview could not finish saving. Please reconnect.", retryable: true,
        });
      } finally {
        deps.close();
      }
    })();
  }

  function fail(code: string, message = "The interview could not continue.") {
    if (!alive()) return;
    deps.logger.error("Viva live session failed", { attemptId, code });
    send({ type: "error", code, message, retryable: false });
    end("technical_failure");
  }

  function beginClosing(reason: "completed" | "time", interrupt = false) {
    cancelSoftClose?.();
    cancelMoreTime?.();
    if (interrupt) {
      stopped.abort();
      if (pending) cancelReply(pending.turn);
      if (current) cancelReply(current);
      voice.cancelAll();
    }
    const turn = interrupt ? current : undefined;
    const said = turn && !turn.saved ? turn.text || toReadableText(turn.endpoint.text()) : "";
    setState("closing");
    const { text, audioId } = playPhrase("closing", said ? detectedLanguage(said) : undefined);
    if (turn && (said || turn.ended) && !turn.saved) saveInterrupted(turn, audioId);
    else turn?.endpoint.close();
    closingAudio = audioId;
    const saveAndEnd = () => {
      if (!alive()) return;
      recorder?.line(nextSequence, audioId);
      append(examinerRow("CLOSING", text));
      end(reason);
    };
    return { audioId, finish: () => {
      conclude = saveAndEnd;
      void voice.waitPlayed(audioId).then(saveAndEnd);
    } };
  }

  function replay(question: Question) {
    const { topic } = question;
    const { language } = interview;
    const languages: SpokenLanguage[] = examinerLanguage === "english" ? ["en"] : [language, language === "en" ? "ur" : "en"];
    // A live line was checked when it was first spoken. Interviews from before that check have no source.
    const readable = languages.some(code => speaksLanguage(question.text, code, speechScript));
    // A simpler wording of a first question is a live line too.
    const opens = question.move === "opening" && !question.details.simplified;
    const canReplay = readable || (!opens && question.checked);
    const recorded = prepared.all(topic).find(({ text }) => text === question.text)
      ?? (opens || !canReplay ? prepared.opener(topic, language) : undefined);
    setState("examiner");
    if (recorded) {
      const again = { ...question, ...recorded };
      return waitToListen(again, repeat(again)!);
    }
    if (opens || !canReplay) return fail("QUESTION_AUDIO_UNAVAILABLE");
    showQuestion(question);
    const stream = voice.startStream({});
    stream.pushText(question.text);
    void stream.finish().then(timing => {
      if (!alive() || closingAudio) return;
      question.clipKey = voice.retainQuestion(stream.audioId);
      if (timing.fallbackUsed || !question.clipKey) return fail("QUESTION_AUDIO_UNAVAILABLE");
      waitToListen(question, stream.audioId);
    });
  }

  const closingNotice = ({ budget } = interview) => ({ startSec: closingNoticeStartSec(budget), softCloseSec: budget.softCloseSec });

  function planSoftClose() {
    cancelSoftClose?.();
    const { softCloseSec, hardCloseSec } = interview.budget;
    if (softCloseSec >= hardCloseSec) return;
    cancelSoftClose = schedule(() => { if (alive() && !closingAudio) beginClosing("completed", true).finish(); }, untilSec(softCloseSec));
  }

  /** Just before the last minute starts: go on when important points are still open. */
  function considerMoreTime() {
    if (!alive() || closingAudio) return;
    const longer = policy.giveMoreTime(interview, elapsedSec());
    if (longer === interview) return;
    interview = longer;
    planSoftClose();
    send({ type: "topic.progress", topicIndex: announcedTopicIndex, closingNotice: closingNotice() });
  }

  function start() {
    if (started || !alive()) return;
    started = true;
    const elapsed = elapsedSec();
    // The time may have run out in the moment the connection was lost.
    interview = policy.giveMoreTime(interview, elapsed);
    const { budget } = interview;
    const { returnWithinMs, returnsLeft } = offlineAllowance(disconnections);
    const step = policy.nextStep(interview, elapsed);
    const topicId = unanswered?.topic.id ?? ("topicId" in step ? step.topicId : interview.activeTopicId);
    announcedTopicIndex = 1 + Math.max(0, ...interview.topicOrder.flatMap((id, index) =>
      id === topicId || interview.topics[id].questionsAsked > 0 ? [index] : []));
    send({
      type: "ready", resumed, elapsedSec: elapsed,
      topicIndex: announcedTopicIndex,
      topicCount: interview.topicOrder.length,
      closingNotice: closingNotice(),
      offline: { returnWithinSec: Math.floor(returnWithinMs / 1_000), returnsLeft },
      ...(deps.speechRate !== undefined && { speechRate: deps.speechRate }),
    });
    const hardClose = () => { if (alive() && !closingAudio) beginClosing("time", true).finish(); };
    if (elapsed >= budget.hardCloseSec) return hardClose();
    cancelHardClose = schedule(hardClose, untilSec(budget.hardCloseSec));
    if (budget.softCloseSec < budget.hardCloseSec) {
      if (elapsed >= budget.softCloseSec) return beginClosing("completed", true).finish();
      planSoftClose();
      if (elapsed < closingNoticeStartSec(budget)) cancelMoreTime = schedule(considerMoreTime, untilSec(closingNoticeStartSec(budget)));
    }
    transcript.connect();

    function begin() {
      if (!alive() || closingAudio) return;
      const elapsed = elapsedSec();
      if (unanswered && !policy.shouldClose(interview, elapsed)) return replay(unanswered);
      const step = policy.nextStep(interview, elapsed);
      if (!greeted && step.kind === "open_topic") {
        setState("examiner");
        const { text, audioId } = playPhrase("greeting");
        recorder?.line(nextSequence, audioId);
        append(examinerRow("OPENING", text));
      }
      setState("examiner");
      advance(step);
    }
    if (studentFirstName) void voice.prepareNamePhrases(studentFirstName, stopped.signal).then(begin);
    else begin();
  }

  return {
    start,
    binary,
    control,
    /** From browser tabs that still have the old button. */
    answerDone() {
      const turn = openTurn();
      if (!turn || (phase !== "listening" && phase !== "thinking")) return;
      cancelReply(turn);
      void answerEnded(turn, "manual", 0);
    },
    audioPlayed: voice.notePlayed,
    audioStarted: voice.noteStarted,
    finishing: () => finish !== undefined,
    leave() { end("left"); },
    disconnect(heardAt = now()) {
      if (disconnection) return disconnection;
      // Every answer is in when the examiner says goodbye, so there is nothing to come back for.
      conclude?.();
      if (!finish) cancelWork(false);
      disconnected = true;
      transcript.close();
      disconnection = finish ?? writes.then(() => deps.release(heardAt));
      return disconnection;
    },
  };
}

export type VivaSession = ReturnType<typeof createSession>;
