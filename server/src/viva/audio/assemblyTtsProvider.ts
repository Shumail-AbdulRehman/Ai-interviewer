import { normalizeText, ttsError, type TtsError, type TtsProvider, type TtsStream } from "./ttsProvider.js";

const ENDPOINT = "https://tts.eu.assemblyai.com/v1/speech";
const FORMAT = "mp3_44100_64";
export const DEFAULT_ASSEMBLY_TTS_MODEL = "assemblyai-tts-1-1";
const FIRST_AUDIO_TIMEOUT_MS = 4_000;
const MAX_RETRY_WAIT_S = 60;
const SENTENCE_END = /[.!?۔؟]["'”’\])]*(?:\s+|$)/u;
// Nothing has been said yet, so a finished clause is worth starting with.
const CLAUSE_END = /[,;:،؛—]\s*$/u;
// A very short first piece ("Right.") is spoken together with what follows.
const MIN_PIECE_LENGTH = 25;

export type AssemblyTtsDeps = {
  apiKey: string;
  voiceId: string;
  modelId?: string;
  language: "english" | "urdu";
  fetch: typeof fetch;
  now(): Date;
  wait?(ms: number, signal?: AbortSignal): Promise<void>;
  logger: Pick<Console, "info" | "error">;
};

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const stop = () => { clearTimeout(timer); reject(signal!.reason as Error); };
  const timer = setTimeout(() => { signal?.removeEventListener("abort", stop); resolve(); }, ms);
  signal?.addEventListener("abort", stop, { once: true });
});

export function createAssemblyTtsProvider({ apiKey, voiceId, modelId = DEFAULT_ASSEMBLY_TTS_MODEL, language, fetch, now, logger, wait = sleep }: AssemblyTtsDeps): TtsProvider {
  if (!apiKey.trim()) throw ttsError("TTS_NOT_CONFIGURED", "Set ASSEMBLYAI_API_KEY to use Viva text to speech.");

  const request = (text: string, stream: boolean, signal?: AbortSignal) => fetch(ENDPOINT, {
    method: "POST",
    headers: { Authorization: apiKey, "content-type": "application/json" },
    body: JSON.stringify({ text, voice_id: voiceId, model_id: modelId, language, encoding: "mp3", sample_rate: 44_100, bit_rate: 64_000, stream }),
    signal,
  });

  function failed(operation: "synthesize" | "stream", message: string, status?: number): TtsError {
    const error = ttsError("TTS_PROVIDER_ERROR", message);
    logger.error("AssemblyAI TTS failed", { code: error.code, operation, status });
    return error;
  }

  async function synthesize(text: string, { signal }: { signal?: AbortSignal } = {}): ReturnType<TtsProvider["synthesize"]> {
    signal?.throwIfAborted();
    const normalized = normalizeText(text);
    if (!normalized) throw ttsError("TTS_INVALID_TEXT", "Text to speech requires nonempty text.");
    for (let attempt = 1; ; attempt++) {
      let response: Response;
      try {
        response = await request(normalized, false, signal);
      } catch {
        signal?.throwIfAborted();
        throw failed("synthesize", "AssemblyAI TTS request failed.");
      }
      if (response.ok) {
        const audio = Buffer.from(await response.arrayBuffer().catch(() => new ArrayBuffer(0)));
        signal?.throwIfAborted();
        if (!audio.length) throw failed("synthesize", "AssemblyAI TTS returned empty audio.");
        return { audio, format: FORMAT, durationMs: null };
      }
      await response.body?.cancel().catch(() => undefined);
      signal?.throwIfAborted();
      // A free account may make 50 requests a minute, and one assignment needs about that many.
      const retryAfter = Number(response.headers.get("retry-after"));
      if (attempt === 4 || (response.status !== 429 && response.status !== 503)) throw failed("synthesize", "AssemblyAI TTS request was rejected.", response.status);
      await wait(Math.min(MAX_RETRY_WAIT_S, retryAfter > 0 ? retryAfter : 5) * 1_000, signal);
    }
  }

  /** Each sentence is one request, sent as soon as the sentence is complete and played in order. */
  function openStream({ signal }: { signal?: AbortSignal } = {}): TtsStream {
    const stopping = new AbortController();
    const pieces: Promise<Response>[] = [];
    let text = "";
    let closed = false;
    let finished = false;
    let reading = false;
    let hasAudio = false;
    let spoken = false;
    let firstPushAt: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let audioCallback: ((audio: Buffer) => void) | undefined;
    let doneCallback: (() => void) | undefined;
    let errorCallback: ((error: TtsError) => void) | undefined;

    function cancel() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      audioCallback = doneCallback = errorCallback = undefined;
      stopping.abort();
    }

    function fail(error: TtsError) {
      const notify = errorCallback;
      cancel();
      notify?.(error);
    }

    function speak(piece: string) {
      const normalized = normalizeText(piece);
      if (!normalized) return;
      spoken = true;
      const response = request(normalized, true, stopping.signal);
      // It is read later, in its turn.
      response.catch(() => undefined);
      pieces.push(response);
      void read();
    }

    async function read() {
      if (reading) return;
      reading = true;
      try {
        for (let next = pieces.shift(); next && !closed; next = pieces.shift()) {
          const response = await next;
          if (closed) return;
          if (!response.ok || !response.body) return fail(failed("stream", "AssemblyAI TTS rejected the stream.", response.status));
          for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
            if (closed) return;
            if (!chunk.length) continue;
            if (!hasAudio) {
              hasAudio = true;
              clearTimeout(timer);
              logger.info("AssemblyAI TTS first audio", { elapsedMs: now().getTime() - firstPushAt! });
            }
            audioCallback?.(Buffer.from(chunk));
          }
        }
      } catch {
        if (!closed) fail(failed("stream", "AssemblyAI TTS stream failed."));
      } finally {
        reading = false;
      }
      complete();
    }

    function complete() {
      if (closed || !finished || reading || pieces.length) return;
      if (firstPushAt !== undefined && !hasAudio) return fail(failed("stream", "AssemblyAI TTS completed without audio."));
      const notify = doneCallback;
      cancel();
      notify?.();
    }

    if (signal?.aborted) cancel();
    else signal?.addEventListener("abort", cancel, { once: true });

    return {
      pushText(chunk) {
        if (closed || finished) return;
        if (firstPushAt === undefined) {
          firstPushAt = now().getTime();
          timer = setTimeout(() => {
            const error = ttsError("TTS_TIMEOUT", "AssemblyAI TTS did not send first audio in time.");
            logger.error("AssemblyAI TTS failed", { code: error.code, operation: "stream" });
            fail(error);
          }, FIRST_AUDIO_TIMEOUT_MS);
        }
        text += `${text && !/^\s/u.test(chunk) && !/\s$/u.test(text) ? " " : ""}${chunk}`;
        for (let from = 0; ;) {
          const end = SENTENCE_END.exec(text.slice(from));
          if (!end) break;
          from += end.index + end[0].length;
          if (from < MIN_PIECE_LENGTH) continue;
          speak(text.slice(0, from));
          text = text.slice(from);
          from = 0;
        }
        if (!spoken && text.length >= MIN_PIECE_LENGTH && CLAUSE_END.test(text)) {
          speak(text);
          text = "";
        }
      },
      finish() {
        if (closed || finished) return;
        finished = true;
        speak(text);
        text = "";
        complete();
      },
      onAudio(cb) { if (!closed) audioCallback = cb; },
      onDone(cb) { if (!closed) doneCallback = cb; },
      onError(cb) { if (!closed) errorCallback = cb; },
      cancel,
    };
  }

  return { synthesize, openStream };
}
