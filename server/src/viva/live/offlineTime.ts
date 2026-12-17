import { z } from "zod";

/** How long and how often a student may lose the connection in one interview. */
export const OFFLINE_TOTAL_MS = 5 * 60_000;
export const RETURNS = 3;
/** A shorter disconnection uses no return. Its time still counts. */
export const SHORT_DROP_MS = 30_000;

const disconnectionsSchema = z.array(z.strictObject({ from: z.number(), to: z.number() }).refine(({ from, to }) => from <= to));
/** Moments in milliseconds, oldest first: when the student was last heard, and when they were back. */
export type Disconnection = z.infer<typeof disconnectionsSchema>[number];

export function readDisconnections(stored: unknown): Disconnection[] {
  return disconnectionsSchema.safeParse(stored).data ?? [];
}

/** Offline time up to a moment. Later disconnections are left out, so it also fits messages from before them. */
export function offlineMs(disconnections: readonly Disconnection[], at = Infinity): number {
  return disconnections.reduce((total, { from, to }) => total + Math.max(0, Math.min(to, at) - from), 0);
}

/** How long the interview had really been running at a moment. */
export function runningMs(startMs: number, disconnections: readonly Disconnection[], at: number): number {
  return Math.max(0, at - startMs - offlineMs(disconnections, at));
}

/** What a student has left if the connection drops now. */
export function offlineAllowance(disconnections: readonly Disconnection[]) {
  const returnsLeft = Math.max(0, RETURNS - disconnections.filter(({ from, to }) => to - from >= SHORT_DROP_MS).length);
  const totalLeft = Math.max(0, OFFLINE_TOTAL_MS - offlineMs(disconnections));
  return { returnsLeft, returnWithinMs: returnsLeft > 0 ? totalLeft : Math.min(totalLeft, SHORT_DROP_MS) };
}

type StoredInterview = { startedAt: Date | null; endedAt: Date | null; disconnections: unknown; disconnectedAt: Date | null };

/** The length of a finished interview and its disconnections. One that nobody came back from lasts until the end. */
export function interviewTimes({ startedAt, endedAt, disconnections: stored, disconnectedAt }: StoredInterview) {
  const disconnections = readDisconnections(stored);
  if (disconnectedAt && endedAt && disconnectedAt <= endedAt) {
    disconnections.push({ from: disconnectedAt.getTime(), to: endedAt.getTime() });
  }
  return {
    durationSec: startedAt && endedAt ? Math.floor(runningMs(startedAt.getTime(), disconnections, endedAt.getTime()) / 1_000) : null,
    disconnections: { count: disconnections.length, offlineSec: Math.round(offlineMs(disconnections) / 1_000) },
  };
}
