import type { ContinuousTranscriptCallbacks, ContinuousTranscriptStream } from "../../services/elevenLabsRealtimeStt.service.js";

const KEEP_ALIVE_MS = 5_000;
const COMMIT_TIMEOUT_MS = 2_500;
// Providers limit how long one connection may last, so replace it between answers well before that.
const RENEW_AFTER_MS = 8 * 60_000;
const MAX_ANSWER_BYTES = 20 * 1024 * 1024;

export type OpenContinuousTranscript = (
  sampleRate: number, callbacks: ContinuousTranscriptCallbacks, signal: AbortSignal,
) => Promise<ContinuousTranscriptStream>;

export type TranscriptEvents = {
  /** The whole answer so far. */
  onPartial(text: string, turnProbability: number | null): void;
  /** Realtime transcription has failed twice during this answer. Use the recorded audio instead. */
  onDegraded(): void;
};

type Deps = {
  sampleRate: number;
  open: OpenContinuousTranscript;
  now(): Date;
  schedule(callback: () => void, delayMs: number): () => void;
  logger: Pick<Console, "error">;
};

type Answer = { frames: Buffer[]; bytes: number; committed: string; failures: number };

const join = (...parts: string[]) => parts.map(part => part.trim()).filter(Boolean).join(" ");

/** Keeps one transcription connection open for the whole interview and splits it into answers. */
export function createTranscriptSession(events: TranscriptEvents, { sampleRate, open, now, schedule, logger }: Deps) {
  const closing = new AbortController();
  let connection: { stream: ContinuousTranscriptStream; openedAt: number } | undefined;
  let opening: Promise<void> | undefined;
  // Events from a replaced connection carry an old number and are ignored.
  let generation = 0;
  let answer: Answer | undefined;
  let finishing: { answer: Answer; settle(text: string): void } | undefined;
  let cancelKeepAlive: (() => void) | undefined;

  function connect() {
    if (opening || connection || closing.signal.aborted) return;
    const current = ++generation;
    const isCurrent = () => current === generation && !closing.signal.aborted;
    opening = open(sampleRate, {
      onPartial(text, probability) {
        // While a commit is pending, partial text still belongs to the answer that was just finished.
        if (!isCurrent() || !answer || finishing) return;
        if (text.trim()) events.onPartial(join(answer.committed, text), probability);
      },
      onCommitted(text) {
        if (!isCurrent()) return;
        if (finishing) return finishing.settle(text);
        // The service commits long answers by itself.
        if (answer) answer.committed = join(answer.committed, text);
      },
      onError(error) {
        if (!isCurrent()) return;
        logger.error("Viva transcription connection lost", { reason: error.reason ?? "unknown" });
        failed();
      },
    }, closing.signal).then(stream => {
      if (!isCurrent()) return stream.close();
      opening = undefined;
      connection = { stream, openedAt: now().getTime() };
      // The connection opened late, or replaced one that dropped, so send what was already said in this answer.
      const speaking = finishing?.answer ?? answer;
      if (speaking) {
        speaking.committed = "";
        for (const frame of speaking.frames) stream.send(frame);
      }
      if (finishing) stream.commit();
      keepAlive();
    }).catch((cause: unknown) => {
      if (!isCurrent()) return;
      logger.error("Viva transcription connection failed", { reason: cause instanceof Error && "reason" in cause ? cause.reason : "unknown" });
      failed();
    });
  }

  function drop() {
    generation++;
    opening = undefined;
    connection?.stream.close();
    connection = undefined;
    cancelKeepAlive?.();
  }

  function failed() {
    drop();
    if (finishing) return finishing.settle("");
    if (!answer) return; // The next answer opens a new connection.
    answer.failures++;
    if (answer.failures < 2) connect();
    else if (answer.failures === 2) events.onDegraded();
  }

  function keepAlive() {
    cancelKeepAlive?.();
    cancelKeepAlive = schedule(() => {
      // Without any message the service closes the connection after about 15 seconds.
      connection?.stream.send(Buffer.alloc(Math.round(sampleRate * 0.1) * 2));
      keepAlive();
    }, KEEP_ALIVE_MS);
  }

  return {
    /** Open the connection early, while the examiner is still speaking. */
    connect,
    startAnswer() {
      if (finishing) finishing.settle("");
      answer = { frames: [], bytes: 0, committed: "", failures: 0 };
      if (connection && now().getTime() - connection.openedAt >= RENEW_AFTER_MS) drop();
      connect();
    },
    /** Returns false when the answer is too long to hold. */
    audio(frame: Buffer): boolean {
      if (!answer || finishing) return true;
      if (answer.bytes + frame.length > MAX_ANSWER_BYTES) return false;
      answer.frames.push(frame);
      answer.bytes += frame.length;
      if (connection) {
        connection.stream.send(frame);
        keepAlive();
      }
      return true;
    },
    /** Finish the answer and get its final text, or `best` when the service does not reply in time. */
    finishAnswer(best: string): Promise<{ text: string; pcm: Buffer }> {
      const ended = answer;
      answer = undefined;
      if (!ended) return Promise.resolve({ text: "", pcm: Buffer.alloc(0) });
      const pcm = Buffer.concat(ended.frames, ended.bytes);
      if (!connection || !ended.bytes) return Promise.resolve({ text: best, pcm });
      return new Promise(resolve => {
        const cancel = schedule(() => {
          // A late reply would be mistaken for the next answer, so start that one on a new connection.
          drop();
          settle("");
        }, COMMIT_TIMEOUT_MS);
        function settle(text: string) {
          if (finishing?.answer !== ended) return;
          finishing = undefined;
          cancel();
          resolve({ text: text ? join(ended!.committed, text) : best, pcm });
        }
        finishing = { answer: ended, settle };
        connection!.stream.commit();
      });
    },
    /** Audio of the answer in progress. */
    recording: () => answer ? Buffer.concat(answer.frames, answer.bytes) : Buffer.alloc(0),
    close() {
      closing.abort();
      finishing?.settle("");
      drop();
      answer = undefined;
    },
  };
}

export type TranscriptSession = ReturnType<typeof createTranscriptSession>;
