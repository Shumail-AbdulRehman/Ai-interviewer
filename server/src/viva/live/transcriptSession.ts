import type { ContinuousTranscriptCallbacks, ContinuousTranscriptStream } from "../../services/elevenLabsRealtimeStt.service.js";

const KEEP_ALIVE_MS = 5_000;
const COMMIT_TIMEOUT_MS = 2_500;
// Providers limit how long one connection may last, so replace it between answers well before that.
const RENEW_AFTER_MS = 8 * 60_000;
const MAX_ANSWER_BYTES = 20 * 1024 * 1024;
// How long to wait before each new try after a lost connection. The answer is kept and sent again, so a short fault costs nothing.
const RETRY_DELAYS_MS = [0, 500, 1_500, 3_000];
// Trying again cannot help with these.
const LASTING_FAULTS = new Set(["provider_quota_exceeded", "provider_auth_error", "provider_unaccepted_terms", "STT_NOT_CONFIGURED"]);

export type OpenContinuousTranscript = (
  sampleRate: number, callbacks: ContinuousTranscriptCallbacks, signal: AbortSignal,
) => Promise<ContinuousTranscriptStream>;

export type TranscriptEvents = {
  /** The whole answer so far. */
  onPartial(text: string, turnProbability: number | null): void;
  /** The student cannot be heard, and trying again did not help. There is no other service to switch to. */
  onUnavailable(reason: string): void;
};

type Deps = {
  sampleRate: number;
  open: OpenContinuousTranscript;
  now(): Date;
  schedule(callback: () => void, delayMs: number): () => void;
  logger: Pick<Console, "error">;
};

type Answer = { frames: Buffer[]; bytes: number; committed: string; failures: number };

const faultReason = (cause: unknown) => {
  const { reason, code } = (cause ?? {}) as { reason?: unknown; code?: unknown };
  return typeof reason === "string" ? reason : typeof code === "string" ? code : "unknown";
};

const join = (...parts: string[]) => parts.map(part => part.trim()).filter(Boolean).join(" ");

/** Keeps one transcription connection open for the whole interview and splits it into answers. */
export function createTranscriptSession(events: TranscriptEvents, { sampleRate, open, now, schedule, logger }: Deps) {
  const closing = new AbortController();
  let connection: { stream: ContinuousTranscriptStream; openedAt: number } | undefined;
  let opening: Promise<void> | undefined;
  // Events from a replaced connection carry an old number and are ignored.
  let generation = 0;
  let answer: Answer | undefined;
  let finishing: { answer: Answer; settle(text?: string): void } | undefined;
  let cancelKeepAlive: (() => void) | undefined;
  let cancelRetry: (() => void) | undefined;

  function connect() {
    if (opening || connection || closing.signal.aborted) return;
    cancelRetry?.();
    cancelRetry = undefined;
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
        logger.error("Viva transcription connection lost", { reason: faultReason(error) });
        failed(faultReason(error));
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
      logger.error("Viva transcription connection failed", { reason: faultReason(cause) });
      failed(faultReason(cause));
    });
  }

  function drop() {
    generation++;
    opening = undefined;
    connection?.stream.close();
    connection = undefined;
    cancelKeepAlive?.();
    cancelRetry?.();
    cancelRetry = undefined;
  }

  function failed(reason: string) {
    drop();
    finishing?.settle();
    if (LASTING_FAULTS.has(reason)) return events.onUnavailable(reason);
    if (!answer) return; // The next answer opens a new connection.
    const delay = RETRY_DELAYS_MS[answer.failures++];
    if (delay === undefined) events.onUnavailable(reason);
    else if (delay === 0) connect();
    else cancelRetry = schedule(connect, delay);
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
      finishing?.settle();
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
    /** Finish the answer and get its final text. `lost` means the service did not reply, so the text is only `best`. */
    finishAnswer(best: string): Promise<{ text: string; lost: boolean }> {
      const ended = answer;
      answer = undefined;
      if (!ended) return Promise.resolve({ text: "", lost: false });
      if (!ended.bytes) return Promise.resolve({ text: best, lost: false });
      // A connection that is still opening gets the whole answer, so it is worth the same short wait.
      if (!connection && !opening && !cancelRetry) return Promise.resolve({ text: best, lost: true });
      return new Promise(resolve => {
        const cancel = schedule(() => {
          // A late reply would be mistaken for the next answer, so start that one on a new connection.
          drop();
          settle();
        }, COMMIT_TIMEOUT_MS);
        function settle(text?: string) {
          if (finishing?.answer !== ended) return;
          finishing = undefined;
          cancel();
          resolve({ text: text ? join(ended!.committed, text) : best, lost: text === undefined });
        }
        finishing = { answer: ended, settle };
        connection?.stream.commit();
      });
    },
    close() {
      closing.abort();
      finishing?.settle();
      drop();
      answer = undefined;
    },
  };
}

export type TranscriptSession = ReturnType<typeof createTranscriptSession>;
