import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import type { ContinuousTranscriptCallbacks } from "../src/services/elevenLabsRealtimeStt.service.js";
import { PHRASES } from "../src/viva/audio/phrases.js";
import type { TtsStream } from "../src/viva/audio/ttsProvider.js";
import type { PointUpdate, ReplyFailure } from "../src/viva/contracts/coverage.js";
import type { TopicGuide } from "../src/viva/contracts/topicGuide.js";
import { checkSpokenLine, type ExaminerInput } from "../src/viva/live/examinerPrompt.js";
import type { ExaminerReply, ExaminerRun, RunDecision } from "../src/viva/live/examinerTurn.js";
import * as policy from "../src/viva/live/policy.js";
import type { SimplerQuestion, SimplifyInput } from "../src/viva/live/simplify.js";
import { replayEvent } from "../src/viva/live/replayEvent.js";
import {
  createSession, createSessionVoiceOutput, type AnswerTiming, type SessionContext, type SessionDeps, type SessionFrame,
  type SessionMessage, type StoredSessionMessage,
} from "../src/viva/live/session.js";
import { buildTopicGuide } from "./vivaFixtures.js";

export const base = Date.parse("2026-12-11T10:00:00Z");
export type Frame = Exclude<SessionFrame, Buffer>;

export const guide = buildTopicGuide();
for (const [index, topic] of guide.topics.entries()) {
  topic.openerEnglish = [
    "What is the purpose of a tombstone?", "What does load factor measure?",
    "How do hash tables handle collisions?", "What does a hash function do?",
    "Why do clusters form during linear probing?",
  ][index];
  topic.easierQuestionEnglish = `What is one example of ${topic.name}?`;
  topic.easierQuestion = `${topic.name} ka ek example kya hai?`;
  for (const [order, point] of topic.understandingPoints.entries()) {
    point.followUpEnglish = `What happens in case ${index + 1} number ${order + 1}?`;
  }
}

export const opener = (index: number) => `topic_opener_en:${guide.topics[index].id}`;
export const easier = (index: number) => `topic_easier_en:${guide.topics[index].id}`;
export const pointId = (topic: number, point = 0) => guide.topics[topic].understandingPoints[point].id;
export const point = (topic: number, index = 0) => `point_follow_up_en:${pointId(topic, index)}`;
export const followUp = "You said the slot is empty. What would the search do next?";
export const answerText = "I would make the main slot empty";

/** 20 ms of microphone audio at 16 kHz. */
export function frame(level: number) {
  const pcm = Buffer.alloc(640);
  for (let offset = 0; offset < pcm.length; offset += 2) pcm.writeInt16LE(Math.round((offset % 4 ? 1 : -1) * level * 32_768), offset);
  return pcm;
}

export function fakeClock(offset: number) {
  let time = base + offset;
  const timers = new Set<{ at: number; callback(): void }>();
  return {
    now: () => new Date(time),
    schedule(callback: () => void, delay: number) {
      const timer = { callback, at: time + delay };
      timers.add(timer);
      return () => { timers.delete(timer); };
    },
    /** Let time pass without running timers, as while somebody is talking. */
    skip(ms: number) { time += ms; },
    async tick(ms: number) {
      const end = time + ms;
      for (;;) {
        const timer = [...timers].filter(item => item.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!timer) break;
        timers.delete(timer);
        time = Math.max(time, timer.at);
        timer.callback();
        await setImmediate();
      }
      time = end;
      await setImmediate();
    },
  };
}

export function fakeEvent<T>() {
  const listeners = new Set<(value: T) => void>();
  return {
    subscribe(listener: (value: T) => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    emit(value: T) { for (const listener of listeners) listener(value); },
  };
}

type Decided = Partial<Omit<RunDecision, "speaks">>;

/** A reply the test writes piece by piece. Spoken lines go through the real checks. */
function fakeRun(now: () => Date, input: ExaminerInput) {
  const decision = replayEvent<RunDecision>();
  const speech = replayEvent<string>();
  const reply = replayEvent<ExaminerReply>();
  const updates = replayEvent<PointUpdate[] | null>();
  const slow = replayEvent<void>();
  const timing = { startedAt: now().getTime(), firstTokenAt: undefined as number | undefined };
  let cancelled = false;
  let committed = false;
  const run: ExaminerRun = {
    timing, markCommitted() { committed = true; }, cancel() { cancelled = true; },
    onDecision: decision.subscribe, onSpeech: speech.subscribe, onReply: reply.subscribe,
    onUpdates: updates.subscribe, onSlow: slow.subscribe,
  };
  const ifLive = (emit: () => void) => { if (!cancelled) emit(); };
  const fake = {
    run, input, cancelled: () => cancelled, committed: () => committed,
    decide(made: Decided = {}) {
      timing.firstTokenAt ??= now().getTime();
      const full = { intent: "answer" as const, verdict: "partly" as const, move: "target_gap" as const, target: "", gap: "", ...made };
      const asks = full.move !== "next_topic" && full.move !== "close";
      const speaks = full.intent === "clarify_request" || (full.intent === "answer" && asks && input.mayFollowUp);
      ifLive(() => {
        decision.emit({ ...full, speaks });
        if (!speaks) reply.emit({});
      });
    },
    speak(text: string) { ifLive(() => speech.emit(text)); },
    finish(result: ExaminerReply) { ifLive(() => reply.emit(result)); },
    updates(list: PointUpdate[] | null) { ifLive(() => updates.emit(list)); },
    slow() { ifLive(() => slow.emit()); },
    fail(problem: ReplyFailure) { ifLive(() => { reply.emit({ problem }); updates.emit(null); }); },
    /** A whole reply at once. */
    say(text: string, made: Decided = {}, list: PointUpdate[] = []) {
      const { mirror, question, problem } = checkSpokenLine(text, input);
      assert.equal(problem, undefined, `the test line fails its check: ${problem}`);
      fake.decide(made);
      for (const part of [mirror, question]) if (part) fake.speak(part);
      fake.finish({ line: text });
      fake.updates(list);
    },
    /** A judgement without a question. */
    moveOn(list: PointUpdate[] | null = [], made: Decided = {}) {
      fake.decide({ move: "next_topic", ...made });
      fake.updates(list);
    },
  };
  return fake;
}
export type FakeRun = ReturnType<typeof fakeRun>;

export function fakeSpeech() {
  let sendAudio: (audio: Buffer) => void = () => {};
  let notifyDone: () => void = () => {};
  let notifyError: Parameters<TtsStream["onError"]>[0] = () => {};
  const chunks: string[] = [];
  let silent = false;
  let cancelled = false;
  const stream: TtsStream = {
    onAudio(listener) { sendAudio = listener; },
    onDone(listener) { notifyDone = listener; },
    onError(listener) { notifyError = listener; },
    pushText(text) { chunks.push(text); if (!silent) sendAudio(Buffer.from("stream")); },
    finish() { if (!silent) notifyDone(); },
    cancel() { cancelled = true; },
  };
  return {
    stream, chunks, cancelled: () => cancelled,
    /** Hold back audio until `sound`, as a real provider does for a moment. */
    hold() { silent = true; },
    sound() { silent = false; sendAudio(Buffer.from("stream")); },
    done() { notifyDone(); },
    fail() { notifyError(Object.assign(new Error("Test TTS error"), { code: "TTS_PROVIDER_ERROR" as const })); },
  };
}

type SetupOptions = {
  offset?: number;
  messages?: readonly StoredSessionMessage[];
  /** The browser reports every clip as played at once. */
  automaticPlayback?: boolean;
  missingClips?: string[];
  holdSpeech?: boolean;
  overrides?: Partial<SessionDeps>;
  context?: Partial<SessionContext>;
};

export function setup({ offset = 0, messages = [], automaticPlayback = true, missingClips = [], holdSpeech = false, overrides = {}, context = {} }: SetupOptions = {}) {
  const clock = fakeClock(offset);
  const topicGuide: TopicGuide = context.guide ?? guide;
  const frames: Frame[] = [];
  const clips = new Map([...Object.keys(PHRASES), ...topicGuide.topics.flatMap(({ id, understandingPoints }) => [
    `topic_opener:${id}`, `topic_opener_en:${id}`, `topic_easier:${id}`, `topic_easier_en:${id}`,
    ...understandingPoints.flatMap(({ id: pointId }) => [`point_follow_up:${pointId}`, `point_follow_up_en:${pointId}`]),
  ])].map(key => [key, Buffer.from(key)]));
  for (const key of missingClips) clips.delete(key);
  const audio: string[] = [];
  const speech: ReturnType<typeof fakeSpeech>[] = [];
  const synthesized: string[] = [];
  const stt: { callbacks: ContinuousTranscriptCallbacks; signal: AbortSignal; frames: Buffer[]; commits: number; heard: string }[] = [];
  const runs: FakeRun[] = [];
  /** Requests for easier words. The test answers them. */
  const simpler: { input: SimplifyInput; say(result: SimplerQuestion): Promise<void> }[] = [];
  const writes: SessionMessage[] = [];
  const logs: string[] = [];
  const errors: unknown[] = [];
  const completions: string[] = [];
  const releases: (Date | null)[] = [];
  /** Corrects the final transcript, as the provider sometimes does. */
  const final: { text?: string } = {};
  const voice = createSessionVoiceOutput({
    clips, now: clock.now, logger: { warn() {}, error() {} },
    examinerLanguage: overrides.examinerLanguage, gender: overrides.examinerGender, script: overrides.speechScript,
    send(frame) {
      if (Buffer.isBuffer(frame)) audio.push(frame.toString());
      else {
        frames.push(frame);
        if (automaticPlayback && frame.type === "audio.end") voice.notePlayed(frame.audioId);
      }
      overrides.send?.(frame);
    },
    tts: {
      async synthesize(text) {
        synthesized.push(text);
        return { audio: Buffer.from(text), format: "mp3_44100_64", durationMs: null };
      },
      openStream() {
        const provider = fakeSpeech();
        if (holdSpeech) provider.hold();
        speech.push(provider);
        return provider.stream;
      },
    },
  });
  const session = createSession({
    attemptId: "attempt", sampleRate: 16_000, startedAt: new Date(base), disconnections: [], guide,
    resumed: messages.length > 0, messages, ...context,
  }, {
    voice, policy, ...clock, close() {},
    async append(message) { writes.push(message); },
    async release(date) { releases.push(date); },
    async complete(reason) { completions.push(reason); },
    logger: { info: (line: string) => { logs.push(line); }, error: (...details: unknown[]) => { errors.push(details); } },
    async openTranscript(_rate, callbacks, signal) {
      const result = { callbacks, signal, frames: [] as Buffer[], commits: 0, heard: "" };
      stt.push(result);
      return {
        send(frame) { result.frames.push(frame); },
        commit() {
          result.commits++;
          const text = final.text ?? result.heard;
          result.heard = "";
          queueMicrotask(() => callbacks.onCommitted(text));
        },
        close() {},
      };
    },
    examine(input) {
      const run = fakeRun(clock.now, input);
      runs.push(run);
      return run.run;
    },
    simplify(input) {
      return new Promise(resolve => {
        simpler.push({ input, async say(result) { resolve(result); await setImmediate(); await setImmediate(); } });
      });
    },
    ...overrides,
    send(frame) {
      assert(!Buffer.isBuffer(frame));
      frames.push(frame);
      overrides.send?.(frame);
    },
  });

  function played() {
    const frame = frames.findLast(entry => entry.type === "audio.end");
    assert(frame?.type === "audio.end");
    session.audioPlayed(frame.audioId);
    return setImmediate();
  }
  const isListening = () => frames.findLast(entry => entry.type === "state")?.value === "listening";
  async function startAndListen() {
    session.start();
    await setImmediate();
    await setImmediate();
    if (!automaticPlayback) {
      assert(!isListening());
      await played();
    }
    assert(isListening(), "the session is not listening");
  }
  /** Say something. The text is the whole answer so far, as the transcription service sends it. */
  function speak(text: string, probability: number | null = 0.95) {
    const connection = stt.at(-1)!;
    session.binary(frame(0.2));
    connection.heard = text;
    connection.callbacks.onPartial(text, probability);
  }
  /** Give a whole answer and wait for the examiner to decide that it is over. */
  async function answer(text: string, probability: number | null = 0.95) {
    assert(isListening(), "the student spoke while nobody was listening");
    speak(text, probability);
    await clock.tick(600);
    return runs.at(-1)!;
  }
  const answers = () => writes.filter(row => row.kind === "ANSWER") as (SessionMessage & { timing: AnswerTiming })[];
  const questions = () => writes.filter(row => row.kind === "QUESTION");
  return {
    audio, frames, speech, synthesized, stt, runs, simpler, writes, logs, errors, completions, releases, session, voice, clock, final,
    played, startAndListen, speak, answer, answers, questions, isListening,
  };
}

export function stored(rows: readonly SessionMessage[], createdAt = new Date(base)): StoredSessionMessage[] {
  return rows.map(row => ({ ...structuredClone(row), createdAt }));
}
