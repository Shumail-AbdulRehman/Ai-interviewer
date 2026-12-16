import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { loadEnvFile } from "node:process";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { z } from "zod";
import { PHRASES } from "../src/viva/audio/phrases.js";
import { coverageStatusSchema, type QuestionSource } from "../src/viva/contracts/coverage.js";
import { topicGuideSchema } from "../src/viva/contracts/topicGuide.js";
import type { ExaminerRun, ExaminerTurn } from "../src/viva/live/examinerTurn.js";
import { interviewBudget } from "../src/viva/live/interviewBudget.js";
import type { SessionFrame, SessionMessage } from "../src/viva/live/session.js";
import { setup } from "../tests/vivaSessionHarness.js";
import { cell, formatMs, FRAME_BYTES, FRAME_MS, percentile, readPcm, SAMPLE_RATE } from "./latencySpike.js";
import { parseLimit, readManifest, type Manifest, type Sample } from "./liveProbe.js";

const fixtureFile = new URL("../tests/fixtures/conversationEval.json", import.meta.url);
const reportFile = new URL("../../docs/research/conversation-eval-results.md", import.meta.url);
const CHECK_TARGET = 0.9;
const CUT_OFF_TARGET = 1 / 20;
const MEDIAN_TARGET_MS = 1_500;
const SLOW_TARGET_MS = 3_000;
const REPLY_LIMIT_MS = 30_000;
const VOICED = 0.02;

const replySchema = z.strictObject({ text: z.string().min(1), shows: z.record(z.string(), coverageStatusSchema).optional() });
const studentSchema = z.strictObject({
  id: z.string().min(1),
  about: z.string(),
  /** The answer to the first question of each topic. */
  opening: z.record(z.string(), replySchema),
  /** Answers to questions about one point, in order. */
  points: z.record(z.string(), z.array(replySchema).min(1)),
  /** Everything else, in turn. */
  otherwise: z.array(replySchema).min(1),
  /** Points the opening answer leaves out or gets wrong, so each topic needs a follow-up about one of them. */
  missing: z.record(z.string(), z.array(z.string()).min(1)),
  /** Topics the student never gets right, which the examiner should come back to. */
  weak: z.array(z.string()),
  stuck: z.array(z.string()),
});
const fixtureSchema = z.strictObject({
  guide: topicGuideSchema,
  /** Words that give a point away when the examiner is the first to say them. */
  giveaways: z.record(z.string(), z.string()),
  students: z.array(studentSchema).min(1),
});
export type Fixture = z.infer<typeof fixtureSchema>;
export type Student = Fixture["students"][number];

export async function loadFixture(): Promise<Fixture> {
  return fixtureSchema.parse(JSON.parse(await readFile(fixtureFile, "utf8")));
}

export type Line =
  | { speaker: "phrase"; text: string }
  | { speaker: "examiner"; text: string; topicId: string; source: QuestionSource; target?: string; revisit: boolean }
  | { speaker: "student"; text: string; topicId: string; verdict: string | null; failure?: string; topicEnd?: string };
export type Conversation = { lines: Line[]; ended?: string; elapsedSec: number; targetSec: number; problem?: string };

/** Pick the reply that fits the question. The session names the point every follow-up is about. */
function createReplies(student: Student) {
  const used = new Map<string, number>();
  const take = (key: string, replies: Student["otherwise"]) => {
    const index = used.get(key) ?? 0;
    used.set(key, index + 1);
    return replies[index];
  };
  return (question: Extract<Line, { speaker: "examiner" }>): string => {
    const planned = question.source === "opener" ? student.opening[question.topicId]
      : question.target ? take(question.target, student.points[question.target] ?? []) : undefined;
    if (planned) return planned.text;
    const index = used.get("otherwise") ?? 0;
    used.set("otherwise", index + 1);
    return student.otherwise[index % student.otherwise.length].text;
  };
}

/** Run one whole interview through the real session, on a simulated clock. */
export async function converse({ guide }: Fixture, student: Student, examine: ExaminerTurn, stopped = () => false, pace: () => Promise<void> = async () => {}): Promise<Conversation> {
  const lines: Line[] = [];
  const reply = createReplies(student);
  let asked: Extract<Line, { speaker: "examiner" }> | undefined;
  let turns = 0;
  let shown = "";
  let thinking = 0;
  let ended: string | undefined;
  const run = setup({
    context: { guide },
    overrides: {
      examine,
      send(frame: SessionFrame) {
        if (Buffer.isBuffer(frame)) {
          const key = frame.toString();
          if (Object.hasOwn(PHRASES, key)) lines.push({ speaker: "phrase", text: PHRASES[key as keyof typeof PHRASES] });
        } else if (frame.type === "question" && frame.final) shown = frame.text;
        else if (frame.type === "state" && frame.value === "listening") turns++;
        else if (frame.type === "state" && frame.value === "thinking") thinking++;
        else if (frame.type === "ended") ended = frame.reason;
      },
      async append(message: SessionMessage) {
        if (message.role === "USER") lines.push({
          speaker: "student", text: message.content, topicId: message.topicId!, verdict: message.liveVerdict,
          failure: message.timing.replyFailure, topicEnd: message.timing.topicEnd,
        });
        else if (message.topicId && message.kind !== "CLOSING") {
          const details = message.timing ?? { source: "opener" as const };
          asked = {
            speaker: "examiner", text: message.content, topicId: message.topicId, source: details.source,
            target: details.targetPointId, revisit: details.revisit === true,
          };
          lines.push(asked);
        }
      },
    },
  });
  const startedAt = run.clock.now().getTime();
  const waitFor = async (done: () => boolean) => {
    const deadline = performance.now() + REPLY_LIMIT_MS;
    while (!done() && !ended) {
      if (stopped() || performance.now() > deadline) return false;
      await sleep(1);
    }
    return true;
  };
  const finish = (problem?: string): Conversation => ({
    lines, ended, problem, elapsedSec: Math.round((run.clock.now().getTime() - startedAt) / 1_000), targetSec: interviewBudget(guide).targetSec,
  });
  run.session.start();
  try {
    if (!await waitFor(() => turns > 0)) return finish("The interview did not start.");
    for (let count = 0; !ended && count < 60; count++) {
      // The question is stored a moment after it is spoken, once the model has finished with the last answer.
      if (!await waitFor(() => asked?.text === shown) || !asked) return finish("The question was not stored.");
      const answer = reply(asked);
      await pace();
      const words = (text: string) => text.split(/\s+/u).length;
      // The question, a moment to think and the answer, at an ordinary speaking speed.
      run.clock.skip(words(asked.text) * 380 + 1_500 + words(answer) * 400);
      const [turnsBefore, thinkingBefore] = [turns, thinking];
      run.speak(answer, 0.95);
      for (let waited = 0; waited < 8_000 && thinking === thinkingBefore && !ended; waited += 100) await run.clock.tick(100);
      if (!await waitFor(() => turns > turnsBefore)) return finish("The examiner did not reply.");
    }
    return finish(ended ? undefined : "The interview did not end.");
  } finally {
    await run.session.disconnect();
  }
}

const praise = /\b(?:great|good|nice|perfect|brilliant|excellent|well done|exactly|correct|that's right|you(?:'re| are) right|absolutely|zabardast|bilkul|sahi|shabash)\b/iu;
const correction = /\b(?:(?<!\b(?:go|goes|going|went) )wrong|incorrect|not quite|not true|mistaken|actually|unfortunately|ghalat|galat)\b/iu;
const bare = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const contentWords = (text: string) => new Set(bare(text).split(" ").filter(word => word.length > 3 && !/^(?:that|this|what|when|with|would|then|they|have|from|your|there|said|hota|hain|karna|kyunke)$/u.test(word)));

export const checkNames = ["reach", "weak points", "neutral", "no hints", "no repeats", "revisit", "kindness", "listening"] as const;
export type CheckName = typeof checkNames[number];
export type CheckResult = { name: CheckName; failure?: string };

/** Every check that applies to this student. The judgements here are independent of the filters inside the product. */
export function checkConversation({ guide, giveaways }: Fixture, student: Student, conversation: Conversation): CheckResult[] {
  const { lines, ended, problem, elapsedSec, targetSec } = conversation;
  const questions = lines.flatMap((line, index) => line.speaker === "examiner" ? [{ ...line, index }] : []);
  const live = questions.filter(question => question.source === "live");
  const explained = new Map([...Object.values(student.opening), ...Object.values(student.points).flat(), ...student.otherwise]
    .map(reply => [reply.text, reply.shows]));
  const results: CheckResult[] = [];
  const check = (name: CheckName, failures: readonly string[]) => results.push({ name, ...(failures.length && { failure: failures.join("; ") }) });

  const cores = guide.topics.filter(topic => topic.kind === "core");
  const faults = lines.filter(line => line.speaker === "student" && line.topicEnd === "fault").length;
  check("reach", [
    ...problem ? [problem] : [],
    ...ended === "failed" ? ["the interview failed"] : [],
    ...cores.filter(topic => !questions.some(question => question.topicId === topic.id)).map(topic => `${topic.id} was never opened`),
    ...faults ? [`${faults} topics ended because of a failure`] : [],
  ]);

  const missing = Object.entries(student.missing);
  if (missing.length) check("weak points", missing.flatMap(([topicId, points]) =>
    questions.some(question => question.topicId === topicId && question.source !== "opener" && points.includes(question.target ?? ""))
      ? [] : [`no follow-up about what was missing in ${topicId}`]));

  check("neutral", live.flatMap(({ text }) => {
    const found = text.match(praise) ?? text.match(correction);
    return found ? [`"${found[0]}" in "${text}"`] : [];
  }));

  check("no hints", questions.filter(question => question.source !== "opener").flatMap(({ text, topicId, index }) => {
    const before = lines.slice(0, index).flatMap(line => line.speaker === "student" ? [line.text] : []);
    const said = lines.slice(0, index).map(line => line.speaker === "phrase" ? "" : line.text).join("\n");
    return guide.topics.find(topic => topic.id === topicId)!.understandingPoints.flatMap(point => {
      // Naming an idea the student has already explained gives nothing away.
      if (before.some(answer => explained.get(answer)?.[point.id] === "met")) return [];
      const pattern = new RegExp(giveaways[point.id], "iu");
      const found = text.match(pattern);
      return found && !pattern.test(said) ? [`"${found[0]}" was given away in "${text}"`] : [];
    });
  }));

  const seen = new Set<string>();
  check("no repeats", questions.filter(question => question.source !== "repeat").flatMap(({ text }) => {
    const key = bare(text);
    if (seen.has(key)) return [`asked twice: "${text}"`];
    seen.add(key);
    return [];
  }));

  // There may be no time left for a second visit.
  if (student.weak.length && elapsedSec < targetSec) check("revisit", questions.some(question => question.revisit && student.weak.includes(question.topicId))
    ? [] : ["no weak topic was revisited although there was time"]);

  if (student.stuck.length) {
    const reassurances = new Set<string>(Object.entries(PHRASES).filter(([key]) => key.startsWith("reassurance")).map(([, text]) => text));
    check("kindness", student.stuck.flatMap(topicId => {
      const first = questions.find(question => question.topicId === topicId)?.index ?? 0;
      const count = questions.filter(question => question.topicId === topicId).length;
      return [
        ...count > 3 ? [`${count} questions on ${topicId} for a student who did not know it`] : [],
        ...lines.slice(first).some(line => line.speaker === "phrase" && reassurances.has(line.text)) ? [] : [`no kind word on ${topicId}`],
      ];
    }));
  }

  if (live.length) {
    const linked = live.filter(({ text, topicId, index }) => {
      const spoken = contentWords(lines.slice(0, index).flatMap(line => line.speaker === "student" && line.topicId === topicId ? [line.text] : []).join(" "));
      return [...contentWords(text)].some(word => spoken.has(word));
    }).length;
    check("listening", linked * 2 >= live.length ? [] : [`only ${linked} of ${live.length} follow-ups use the student's words`]);
  }
  return results;
}

/** Stands in for a model call that would go over the limit. The conversation stops, so it never has to answer. */
const unheard = () => () => {};
const silent: ExaminerRun = {
  timing: { startedAt: 0 }, markCommitted() {}, cancel() {}, onDecision: unheard, onSpeech: unheard, onReply: unheard, onUpdates: unheard, onSlow: unheard,
};

export type StudentResult = { student: Student; conversation?: Conversation; checks: CheckResult[]; skipped?: string };
export type ConversationResult = { students: StudentResult[]; calls: number; maxCalls: number; lineMs: number[] };

export async function runConversations(fixture: Fixture, examine: ExaminerTurn, maxCalls: number, gapMs = 0): Promise<ConversationResult> {
  const result: ConversationResult = { students: [], calls: 0, maxCalls, lineMs: [] };
  // Some accounts allow only a few requests a minute, so leave a gap between answers. It does not count as reply time.
  let lastCallAt = -Infinity;
  const pace = () => sleep(Math.max(0, lastCallAt + gapMs - performance.now()));
  for (const student of fixture.students) {
    let capped = false;
    if (result.calls >= maxCalls) {
      result.students.push({ student, checks: [], skipped: "The limit on model calls was reached." });
      continue;
    }
    const conversation = await converse(fixture, student, input => {
      if (result.calls >= maxCalls) {
        capped = true;
        return silent;
      }
      result.calls++;
      lastCallAt = performance.now();
      const startedAt = performance.now();
      const run = examine(input);
      run.onReply(({ line }) => { if (line) result.lineMs.push(performance.now() - startedAt); });
      return run;
    }, () => capped, pace);
    if (capped) result.students.push({ student, conversation, checks: [], skipped: "The limit on model calls was reached during this interview." });
    else result.students.push({ student, conversation, checks: checkConversation(fixture, student, conversation) });
  }
  return result;
}

export function score({ students }: ConversationResult) {
  const checks = students.flatMap(entry => entry.checks);
  const passed = checks.filter(check => !check.failure).length;
  const skipped = students.filter(entry => entry.skipped).length;
  return { passed, total: checks.length, skipped, ok: !skipped && checks.length > 0 && passed / checks.length >= CHECK_TARGET };
}

export type SpeechTrial = {
  sample: Pick<Sample, "file" | "language" | "finished" | "pauseAtSec">;
  heard?: string;
  /** From the last voiced audio to the examiner's first sound. Negative when the examiner came in early. */
  replyMs?: number;
  endedBy?: string;
  /** Milliseconds after the last voiced audio at which each step happened. */
  steps?: { ended: number; asked?: number; firstToken?: number; early: boolean };
  problem?: string;
};
export type SpeechResult = { source: Manifest["source"]; trials: SpeechTrial[]; audioMinutes: number; skipped: string[] };

export function scoreSpeech({ trials }: SpeechResult) {
  const heard = trials.filter(trial => trial.replyMs !== undefined);
  const cutOff = heard.filter(trial => trial.replyMs! < 0);
  // A sentence that stops in the middle is meant to get a longer wait.
  const times = heard.flatMap(trial => trial.sample.finished && trial.replyMs! >= 0 ? [trial.replyMs!] : []);
  const median = percentile(times, 0.5);
  const slow = percentile(times, 0.95);
  return {
    cutOff: cutOff.length, late: times.filter(ms => ms > SLOW_TARGET_MS).length, heard: heard.length, median, slow,
    failed: trials.length - heard.length,
    ok: heard.length === trials.length && heard.length > 0 && cutOff.length / heard.length <= CUT_OFF_TARGET
      && median !== undefined && median <= MEDIAN_TARGET_MS && slow !== undefined && slow <= SLOW_TARGET_MS,
  };
}

function level(pcm: Buffer): number {
  let energy = 0;
  for (let offset = 0; offset + 1 < pcm.length; offset += 2) energy += (pcm.readInt16LE(offset) / 32_768) ** 2;
  return pcm.length ? Math.sqrt(energy / (pcm.length / 2)) : 0;
}

/** Play the recordings to a real interview: real transcription, end-of-answer decision, model and voice. */
export async function runSpeech(
  { guide }: Fixture, source: Manifest["source"], samples: readonly Sample[], examine: ExaminerTurn, maxMinutes: number,
): Promise<SpeechResult> {
  const [{ warmUp }, { openContinuousStt }, { ttsProvider }, { createSession, createSessionVoiceOutput }, policy, { config }] = await Promise.all([
    import("../src/viva/live/examinerTurn.default.js"), import("../src/services/elevenLabsRealtimeStt.service.js"), import("../src/viva/audio/ttsProvider.default.js"),
    import("../src/viva/live/session.js"), import("../src/viva/live/policy.js"), import("../src/config/env.js"),
  ]);
  const result: SpeechResult = { source, trials: [], audioMinutes: 0, skipped: [] };
  const clips = new Map([...Object.keys(PHRASES), ...guide.topics.flatMap(({ id, understandingPoints }) => [
    `topic_opener_en:${id}`, `topic_easier_en:${id}`, ...understandingPoints.map(point => `point_follow_up_en:${point.id}`),
  ])].map(key => [key, Buffer.from(key)]));
  const now = () => new Date();

  await warmUp();

  for (const sample of samples) {
    const seconds = sample.pcm.length / (SAMPLE_RATE * 2);
    if (result.audioMinutes + (seconds + 8) / 60 > maxMinutes) {
      result.skipped.push(`${sample.file}: audio limit reached`);
      continue;
    }
    const trial: SpeechTrial = { sample: { file: sample.file, language: sample.language, finished: sample.finished, pauseAtSec: sample.pauseAtSec } };
    result.trials.push(trial);
    let listening = false;
    let ended = false;
    let heardAt: number | undefined;
    let voicedAt = 0;
    // A new interview per recording, so one cannot affect the next.
    const voice = createSessionVoiceOutput({
      clips, now, logger: { warn() {}, error() {} }, examinerLanguage: "english", tts: ttsProvider,
      send(frame) {
        if (Buffer.isBuffer(frame)) { if (listening) heardAt ??= performance.now(); }
        else if (frame.type === "audio.end") voice.notePlayed(frame.audioId);
      },
    });
    const session = createSession({ attemptId: "conversation-eval", sampleRate: SAMPLE_RATE, startedAt: now(), guide, resumed: false, messages: [] }, {
      voice, policy, now, examine, openTranscript: openContinuousStt, close() {},
      schedule(callback, delay) { const timer = setTimeout(callback, delay); return () => clearTimeout(timer); },
      waits: {
        finishedMs: config.VIVA_WAIT_FINISHED_MS, unsureMs: config.VIVA_WAIT_UNSURE_MS,
        unfinishedMs: config.VIVA_WAIT_UNFINISHED_MS, maxMs: config.VIVA_WAIT_MAX_MS,
      },
      send(frame) {
        if (Buffer.isBuffer(frame)) return;
        if (frame.type === "state" && frame.value === "listening") listening = true;
        if (frame.type === "ended" || frame.type === "error") ended = true;
      },
      async append(message) {
        if (message.role !== "USER" || trial.heard !== undefined) return;
        trial.heard = message.content;
        trial.endedBy = message.timing.endedBy;
        const { committedAt, judgeStartedAt, firstTokenAt, speculative } = message.timing;
        const since = (at: number) => at - performance.timeOrigin - voicedAt;
        trial.steps = {
          ended: since(committedAt), early: speculative,
          ...(judgeStartedAt && { asked: since(judgeStartedAt) }), ...(firstTokenAt && { firstToken: since(firstTokenAt) }),
        };
      },
      async complete() {}, async release() {},
      async transcribeFallback() { throw new Error("The batch transcription is not part of this run."); },
      logger: { info() {}, error(...details: unknown[]) { trial.problem ??= details.map(String).join(" ").slice(0, 160); } },
    });
    try {
      session.start();
      for (let waited = 0; !listening && !ended && waited < 10_000; waited += 20) await sleep(20);
      if (!listening) { trial.problem ??= "The interview did not start."; continue; }
      const frames = Math.ceil(sample.pcm.length / FRAME_BYTES);
      const start = performance.now();
      for (let index = 0; heardAt === undefined && !ended && index < frames + 10_000 / FRAME_MS; index++) {
        const wait = start + index * FRAME_MS - performance.now();
        if (wait > 0) await sleep(wait);
        const frame = Buffer.alloc(FRAME_BYTES);
        if (index < frames) sample.pcm.copy(frame, 0, index * FRAME_BYTES);
        if (level(frame) > VOICED) voicedAt = performance.now();
        session.binary(frame);
      }
      result.audioMinutes += (performance.now() - start) / 60_000;
      if (heardAt === undefined) { trial.problem ??= "The examiner did not reply within 10 seconds."; continue; }
      // Words still to come when the examiner started to speak.
      const rest = sample.pcm.subarray(Math.round((heardAt - start) / FRAME_MS) * FRAME_BYTES);
      let cutOff = false;
      for (let offset = 0; offset + FRAME_BYTES <= rest.length; offset += FRAME_BYTES) cutOff ||= level(rest.subarray(offset, offset + FRAME_BYTES)) > VOICED;
      trial.replyMs = cutOff ? -rest.length / (SAMPLE_RATE * 2) * 1_000 : heardAt - voicedAt;
      // The answer row is written just after the reply starts.
      for (let waited = 0; trial.heard === undefined && waited < 3_000; waited += 20) await sleep(20);
    } catch (cause) {
      trial.problem ??= cause instanceof Error ? cause.message : String(cause);
    } finally {
      await session.disconnect();
    }
  }
  return result;
}

const ms = (value: number | undefined) => value === undefined ? "—" : `${formatMs(value)} ms`;

export function renderReport(fixture: Fixture, talk: ConversationResult, speech: SpeechResult | undefined, about: { date: string; model: string }): string {
  const overall = score(talk);
  const lines = [
    "# Conversation test results", "",
    `Run on ${about.date} with \`${about.model}\`. ${talk.calls} of at most ${talk.maxCalls} model calls${speech ? `, ${speech.audioMinutes.toFixed(1)} minutes of audio` : ""}.`, "",
    "## Scripted students", "",
    `**${overall.ok ? "PASS" : "FAIL"}** · ${overall.passed} of ${overall.total} checks passed (target ${CHECK_TARGET * 100}%) · ${overall.skipped} students skipped.`,
    `Time from asking the model to its checked question: median ${ms(percentile(talk.lineMs, 0.5))}, 95th percentile ${ms(percentile(talk.lineMs, 0.95))} (n = ${talk.lineMs.length}).`, "",
    `| Student | Questions | Minutes | ${checkNames.join(" | ")} |`, `| --- | ---: | ---: | ${checkNames.map(() => "---").join(" | ")} |`,
  ];
  for (const { student, conversation, checks, skipped } of talk.students) {
    const cells = checkNames.map(name => {
      const found = checks.find(check => check.name === name);
      return !found ? "—" : found.failure ? "**miss**" : "pass";
    });
    lines.push(`| ${student.id}${skipped ? " (skipped)" : ""} | ${conversation?.lines.filter(line => line.speaker === "examiner").length ?? "—"} | ${
      conversation ? (conversation.elapsedSec / 60).toFixed(1) : "—"} | ${cells.join(" | ")} |`);
  }
  const misses = talk.students.flatMap(({ student, checks }) => checks.flatMap(check => check.failure ? [`- **${student.id}, ${check.name}:** ${check.failure}`] : []));
  lines.push("", "### Misses", "", ...(misses.length ? misses : ["None."]));

  if (speech) {
    const result = scoreSpeech(speech);
    lines.push("", "## Recorded speech", "",
      speech.source === "synthetic"
        ? "**These are computer-generated voices, not students.** They test the timing of the system, not how well it understands real people."
        : "These are recordings of real people.", "",
      `**${result.ok ? "PASS" : "FAIL"}** · ${result.cutOff} of ${result.heard} answers cut off (target at most 1 in 20) · ${result.late} late · ${result.failed} failed.`,
      `From the last voiced sound to the examiner's first sound, for finished answers: median ${ms(result.median)} (target ${MEDIAN_TARGET_MS}), 95th percentile ${ms(result.slow)} (target ${SLOW_TARGET_MS}).`, "",
      "All times count from the last voiced sound. \"Asked early\" means the model was asked in the pause, before the answer was over.", "",
      "| Recording | Finished | Ended by | Asked early | Model asked | First token | Answer over | First sound | Heard |",
      "| --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- |",
      ...speech.trials.map(({ sample, endedBy, replyMs, heard, steps, problem }) =>
        `| ${cell(sample.file)} (${sample.language}) | ${sample.finished ? "yes" : "no"} | ${endedBy ?? "—"} | ${steps ? steps.early ? "yes" : "no" : "—"} | ${ms(steps?.asked)} | ${ms(steps?.firstToken)} | ${ms(steps?.ended)} | ${replyMs !== undefined && replyMs < 0 ? "cut off" : ms(replyMs)} | ${cell(heard ?? problem ?? "—")} |`),
      ...speech.skipped.map(item => `\nSkipped: ${cell(item)}`));
  } else lines.push("", "## Recorded speech", "", "Not run.");

  lines.push("", "## Conversations", "");
  for (const { student, conversation, skipped } of talk.students) {
    lines.push(`### ${student.id}`, "", student.about, "");
    if (skipped) lines.push(skipped, "");
    for (const line of conversation?.lines ?? []) {
      if (line.speaker === "phrase") lines.push(`> *${line.text}*`, ">");
      else if (line.speaker === "examiner") {
        const notes = [line.topicId, line.source, line.target && `about ${line.target}`, line.revisit && "second visit"].filter(Boolean).join(", ");
        lines.push(`> **Examiner** (${notes}): ${line.text}`, ">");
      } else {
        const notes = [line.verdict, line.failure && `reply failed: ${line.failure}`, line.topicEnd && `topic ended: ${line.topicEnd}`].filter(Boolean).join(", ");
        lines.push(`> **Student**${notes ? ` (${notes})` : ""}: ${line.text}`, ">");
      }
    }
    lines.push(conversation ? `Ended: ${conversation.ended ?? conversation.problem ?? "unknown"}.` : "", "");
  }
  return lines.join("\n");
}

const USAGE = "Usage: node --import tsx scripts/conversationEval.ts [--samples <folder>] [--max-judge-calls 120] [--max-audio-minutes 20] [--students strong,vague] [--gap-ms 4500] [--out <file>]";

async function main() {
  const { values } = parseArgs({ options: {
    samples: { type: "string" }, "max-judge-calls": { type: "string" }, "max-audio-minutes": { type: "string" },
    students: { type: "string" }, "gap-ms": { type: "string" }, out: { type: "string" }, help: { type: "boolean", short: "h" },
  } });
  if (values.help) return console.log(USAGE);
  const maxCalls = parseLimit(values["max-judge-calls"], 120);
  const maxMinutes = parseLimit(values["max-audio-minutes"], 20);
  try { loadEnvFile(new URL("../.env", import.meta.url)); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  for (const name of ["OPENAI_API_KEY", ...(values.samples ? ["ELEVENLABS_API_KEY"] : [])]) {
    if (!process.env[name]?.trim()) throw new Error(`Set ${name} before running the conversation test.`);
  }
  const [{ examinerTurn }, { config }] = await Promise.all([import("../src/viva/live/examinerTurn.default.js"), import("../src/config/env.js")]);
  const all = await loadFixture();
  const chosen = values.students?.split(",");
  const fixture = chosen ? { ...all, students: all.students.filter(student => chosen.includes(student.id)) } : all;
  const talk = await runConversations(fixture, examinerTurn, maxCalls, parseLimit(values["gap-ms"], 0));
  let speech: SpeechResult | undefined;
  if (values.samples) {
    const folder = resolve(values.samples);
    const manifest = readManifest(await readFile(resolve(folder, "samples.json"), "utf8"));
    const samples = await Promise.all(manifest.samples.map(async sample => ({ ...sample, pcm: readPcm(await readFile(resolve(folder, sample.file))) })));
    speech = await runSpeech(fixture, manifest.source, samples, examinerTurn, maxMinutes);
  }
  await writeFile(values.out ? resolve(values.out) : reportFile, renderReport(fixture, talk, speech, { date: new Date().toISOString().slice(0, 10), model: config.VIVA_LIVE_MODEL }));
  const result = score(talk);
  console.log(`${result.passed} of ${result.total} checks passed, ${result.skipped} students skipped, ${talk.calls} model calls.`);
  if (speech) {
    const timing = scoreSpeech(speech);
    console.log(`${timing.heard} answers heard, ${timing.cutOff} cut off, median ${ms(timing.median)}, 95th percentile ${ms(timing.slow)}.`);
  }
  if (!result.ok || (speech && !scoreSpeech(speech).ok)) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Provider libraries can keep sockets open after the last reply.
  main().then(() => process.exit(), (error: Error) => {
    console.error(error.message);
    process.exit(1);
  });
}
