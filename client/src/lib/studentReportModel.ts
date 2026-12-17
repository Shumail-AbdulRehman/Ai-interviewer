import { plural } from "./shellModel.ts";
import type { SetScoreBody, StudentReport } from "./vivaTypes.ts";

type ProbeStep = StudentReport["topics"][number]["steps"][number];
type Highlight = ProbeStep["highlights"][number];
type Tone = Highlight["tone"];
type AnswerRun = { start: number; text: string; tone: Tone | "plain" };

export function highlightRuns(answer: string, highlights: readonly Highlight[]): AnswerRun[] {
  // The API offsets are half-open UTF-16 indices, matching String.slice.
  const edges = new Map<number, Record<Tone, number>>();
  function addEdge(offset: number, tone: Tone, change: number) {
    const counts = edges.get(offset) ?? { wrong: 0, right: 0 };
    counts[tone] += change;
    edges.set(offset, counts);
  }

  for (const { start, end, tone } of highlights) {
    if (!Number.isInteger(start) || !Number.isInteger(end)) continue;
    const from = Math.max(0, start);
    const to = Math.min(answer.length, end);
    if (from >= to) continue;
    addEdge(from, tone, 1);
    addEdge(to, tone, -1);
  }
  addEdge(answer.length, "right", 0);

  const runs: AnswerRun[] = [];
  let start = 0;
  let wrong = 0;
  let right = 0;
  for (const [end, change] of [...edges].sort(([a], [b]) => a - b)) {
    if (start < end) {
      const tone = wrong > 0 ? "wrong" : right > 0 ? "right" : "plain";
      const text = answer.slice(start, end);
      const previous = runs.at(-1);
      if (previous?.tone === tone) previous.text += text;
      else runs.push({ start, text, tone });
    }
    wrong += change.wrong;
    right += change.right;
    start = end;
  }

  return runs;
}

export function probeTrailSteps(steps: readonly ProbeStep[]) {
  const questions = new Map(steps.map(step => [step.questionSequence, step.question]));
  return steps.map(step => ({
    ...step,
    answerRuns: step.answer === null ? [] : highlightRuns(step.answer, step.highlights),
    explanations: (step.wrongStatements ?? []).map(evidence => ({
      ...evidence,
      quote: step.answer?.slice(evidence.start, evidence.end) ?? "",
      exposingQuestion: evidence.exposedByQuestionSequence === null
        ? null : questions.get(evidence.exposedByQuestionSequence) ?? null,
    })),
  }));
}

export const scoreOverrideLimits = { min: 0, max: 10, step: 0.5, reasonMin: 3, reasonMax: 500 };

export function validateScoreOverride(scoreInput: string, reasonInput: string):
  | { body: SetScoreBody; errors?: never }
  | { body?: never; errors: { score?: string; reason?: string } } {
  const { min, max, step, reasonMin, reasonMax } = scoreOverrideLimits;
  const score = Number(scoreInput);
  const reason = reasonInput.trim();
  const errors: { score?: string; reason?: string } = {};
  if (!scoreInput.trim() || score < min || score > max || !Number.isInteger(score / step)) {
    errors.score = "Enter a score from 0 to 10 in steps of 0.5.";
  }
  if (reason.length < reasonMin || reason.length > reasonMax) {
    errors.reason = "Enter a reason between 3 and 500 characters.";
  }
  if (errors.score || errors.reason) return { errors };
  return { body: { score, reason } };
}

const reviewLabels = new Map([
  ["unverified_quote", "A quote could not be matched to the transcript."],
  ["low_confidence", "The examiner was less sure about at least one topic."],
  ["batch_stt_fallback", "At least one answer needed a backup transcription."],
  ["interviewer_fault", "The examiner had a technical problem, so some follow-up questions were not asked."],
  ["connection_lost", "The student’s internet connection was lost and they did not come back in time. The mark covers only what was asked."],
]);

export function reviewReasonLabels(reasons: readonly string[]): string[] {
  return [...new Set(reasons.map(reason => reviewLabels.get(reason) ?? "This report needs a manual check."))];
}

export function minutesAndSeconds(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return minutes > 0 ? `${minutes} min ${seconds % 60} s` : `${seconds} s`;
}

export function disconnectionsText({ disconnections }: StudentReport["attempt"]): string | null {
  if (!disconnections?.count) return null;
  return `Lost connection ${plural(disconnections.count, "time")}, ${minutesAndSeconds(disconnections.offlineSec)} offline`;
}

export function isUrdu(text: string): boolean {
  return /[\p{Script=Arabic}&&\p{Letter}]/v.test(text);
}

export function transcriptRuns(text: string) {
  const runs: { start: number; text: string; urdu: boolean }[] = [];
  let start = 0;
  for (const match of text.matchAll(/[\p{Script_Extensions=Arabic}]+(?:[ \t]+[\p{Script_Extensions=Arabic}]+)*/gu)) {
    const [run] = match;
    if (!isUrdu(run)) continue;
    if (start < match.index) runs.push({ start, text: text.slice(start, match.index), urdu: false });
    runs.push({ start: match.index, text: run, urdu: true });
    start = match.index + run.length;
  }
  if (start < text.length) runs.push({ start, text: text.slice(start), urdu: false });
  return runs;
}

export function reportPollInterval(status: StudentReport["attempt"]["markingStatus"] | undefined): number | false {
  return status === "marking" ? 5000 : false;
}
