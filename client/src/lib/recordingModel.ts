import type { InterviewRecording } from "./vivaTypes.ts";

export type RecordingPiece = InterviewRecording["pieces"][number];
type Place = { index: number; offsetMs: number };

/** The pieces are heard one after the other, without the silence that was between them. */
export function recordingTimeline(pieces: readonly RecordingPiece[]) {
  let totalMs = 0;
  const starts = pieces.map(({ durationMs }) => {
    const start = totalMs;
    totalMs += durationMs;
    return start;
  });
  return {
    totalMs,
    startOf: (index: number) => starts[index] ?? totalMs,
    /** Where a moment of the whole recording is. The very end has no piece. */
    placeAt(positionMs: number): Place | null {
      const index = pieces.findIndex(({ durationMs }, at) => positionMs < starts[at] + durationMs);
      return index < 0 ? null : { index, offsetMs: Math.max(0, positionMs - starts[index]) };
    },
    /** The next piece, or the next piece of one transcript line. */
    nextIndex(after: number, line: number | null) {
      const index = pieces.findIndex(({ sequence }, at) => at > after && (line === null || sequence === line));
      return index < 0 ? null : index;
    },
    lines: new Set(pieces.flatMap(({ sequence }) => sequence === null ? [] : [sequence])),
  };
}
