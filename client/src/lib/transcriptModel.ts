import { highlightRuns, transcriptRuns } from "./studentReportModel.ts";
import type { StudentReport, TopicVerdict } from "./vivaTypes.ts";

type Entry = StudentReport["transcript"][number];
type Topic = StudentReport["topics"][number];

export type TranscriptRun = { start: number; text: string; urdu: boolean; tone: "wrong" | "right" | "plain"; hit: boolean };
export type TranscriptTurn = {
  sequence: number;
  speaker: Entry["speaker"];
  elapsed: string;
  createdAt: string;
  newSpeaker: boolean;
  runs: TranscriptRun[];
};
export type TranscriptPart = { topic: { id: string; name: string; verdict: TopicVerdict } | null; turns: TranscriptTurn[] };

function elapsedText(from: string, to: string) {
  const seconds = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** The answer a report step quotes can be a part of what was said, so its offsets move with it. */
function highlightsIn(text: string, steps: readonly Topic["steps"][number][]) {
  return steps.flatMap(({ answer, highlights }) => {
    const at = answer ? text.indexOf(answer) : -1;
    return at < 0 ? [] : highlights.map(({ start, end, tone }) => ({ start: start + at, end: end + at, tone }));
  });
}

function textRuns(text: string, steps: readonly Topic["steps"][number][], term: string): TranscriptRun[] {
  const script = transcriptRuns(text);
  const tones = highlightRuns(text, highlightsIn(text, steps));
  const lower = text.toLowerCase();
  const hits: [number, number][] = [];
  if (term) for (let at = lower.indexOf(term); at >= 0; at = lower.indexOf(term, at + term.length)) hits.push([at, at + term.length]);
  const edges = [...new Set([0, text.length, ...script.map(({ start }) => start), ...tones.map(({ start }) => start), ...hits.flat()])].toSorted((a, b) => a - b);
  return edges.slice(0, -1).map((start, index) => ({
    start,
    text: text.slice(start, edges[index + 1]),
    urdu: script.findLast(run => run.start <= start)?.urdu ?? false,
    tone: tones.findLast(run => run.start <= start)?.tone ?? "plain",
    hit: hits.some(([from, to]) => from <= start && start < to),
  }));
}

/** The whole interview in order, divided where the examiner opens a new topic. */
export function transcriptParts({ transcript, topics }: Pick<StudentReport, "transcript" | "topics">, search = ""): TranscriptPart[] {
  const term = search.trim().toLowerCase();
  const entries = transcript.toSorted((a, b) => a.sequence - b.sequence);
  const openings = new Map<number, Topic>();
  for (const topic of topics) {
    const asked = topic.steps.flatMap(({ questionSequence }) => questionSequence == null ? [] : [questionSequence]);
    if (asked.length) openings.set(Math.min(...asked), topic);
  }
  const steps = topics.flatMap(topic => topic.steps);

  const parts: TranscriptPart[] = [];
  let speaker: Entry["speaker"] | undefined;
  for (const entry of entries) {
    const topic = openings.get(entry.sequence);
    if (topic || parts.length === 0) {
      parts.push({ topic: topic ? { id: topic.id, name: topic.name, verdict: topic.verdict } : null, turns: [] });
      speaker = undefined;
    }
    const text = entry.displayText || entry.text;
    if (term && !text.toLowerCase().includes(term)) continue;
    parts[parts.length - 1].turns.push({
      sequence: entry.sequence,
      speaker: entry.speaker,
      createdAt: entry.createdAt,
      elapsed: elapsedText(entries[0].createdAt, entry.createdAt),
      newSpeaker: entry.speaker !== speaker,
      runs: textRuns(text, steps.filter(({ answerSequence }) => answerSequence === entry.sequence), term),
    });
    speaker = entry.speaker;
  }
  return parts.filter(({ turns }) => turns.length > 0);
}
