import { WebSocket } from "ws";

const SUPPORTED_RATES = new Set([8_000, 16_000, 22_050, 24_000, 44_100, 48_000]);
const MAX_PROVIDER_BUFFER = 1024 * 1024;
const PROVIDER_ERRORS = new Set([
  "auth_error", "quota_exceeded", "transcriber_error", "input_error", "invalid_request", "error",
  "commit_throttled", "unaccepted_terms", "rate_limited", "queue_overflow", "resource_exhausted",
  "session_time_limit_exceeded", "chunk_size_exceeded", "insufficient_audio_activity",
]);
const unavailable = (message: string, reason: string) =>
  Object.assign(new Error(message), { code: "STT_UNAVAILABLE", reason });

export const DEFAULT_ELEVENLABS_STT_MODEL = "scribe_v3_live";
const DEFAULT_ENDPOINT = "wss://api.elevenlabs.io/v1/speech-to-text/realtime";

function readApiKey(): string {
  // A key of its own can be limited to listening.
  const apiKey = process.env.ELEVENLABS_STT_API_KEY?.trim() || process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) throw Object.assign(new Error("Realtime transcription is not configured."), { code: "STT_NOT_CONFIGURED" });
  return apiKey;
}

function checkRate(sampleRate: number) {
  if (!SUPPORTED_RATES.has(sampleRate)) throw Object.assign(new Error("This microphone sample rate is not supported. Reconnect with another browser or device."), { code: "BAD_AUDIO_RATE" });
}

/** One connection for a whole interview. Only the caller ends an answer, by committing. */
export type ContinuousTranscriptStream = {
  send(frame: Buffer): void;
  /** Ask for the final text of everything sent since the last commit. It arrives through `onCommitted`. */
  commit(): void;
  close(): void;
};

export type ContinuousTranscriptCallbacks = {
  onPartial(text: string, turnProbability: number | null): void;
  onCommitted(text: string): void;
  onError(error: Error & { reason?: string }): void;
};

const LANGUAGES: Record<string, Record<string, string>> = {
  ur: { language_code: "ur", secondary_languages: "en" },
  en: { language_code: "en", secondary_languages: "ur" },
  auto: {},
};

export async function openContinuousStt(
  sampleRate: number,
  callbacks: ContinuousTranscriptCallbacks,
  signal: AbortSignal,
  endpoint = DEFAULT_ENDPOINT,
): Promise<ContinuousTranscriptStream> {
  const apiKey = readApiKey();
  checkRate(sampleRate);
  if (signal.aborted) throw unavailable("Realtime transcription was cancelled.", "aborted");
  const url = new URL(endpoint);
  url.search = new URLSearchParams({
    model_id: process.env.ELEVENLABS_STT_MODEL?.trim() || DEFAULT_ELEVENLABS_STT_MODEL,
    audio_format: `pcm_${sampleRate}`,
    commit_strategy: "manual",
    ...LANGUAGES[process.env.ELEVENLABS_STT_LANGUAGE?.trim() || "ur"] ?? LANGUAGES.ur,
  }).toString();
  const chunkBytes = Math.round(sampleRate * 2 * 0.1);
  const socket = new WebSocket(url, { headers: { "xi-api-key": apiKey }, handshakeTimeout: 8_000 });
  let state: "connecting" | "open" | "closed" = "connecting";
  let frames: Buffer[] = [];
  let bytes = 0;

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => stop(unavailable("Realtime transcription took too long to connect.", "connect_timeout")), 8_000);
    const onAbort = () => stop(unavailable("Realtime transcription was cancelled.", "aborted"), true);
    signal.addEventListener("abort", onAbort, { once: true });

    function stop(cause: Error, silent = false) {
      if (state === "closed") return;
      const before = state;
      state = "closed";
      clearTimeout(timeout);
      signal.removeEventListener("abort", onAbort);
      frames = [];
      socket.terminate();
      if (before === "connecting") reject(cause);
      else if (!silent) callbacks.onError(cause);
    }

    function sendChunk(audio: Buffer, commit: boolean) {
      if (state !== "open" || socket.readyState !== WebSocket.OPEN) return;
      if (socket.bufferedAmount > MAX_PROVIDER_BUFFER) return stop(unavailable("Realtime transcription cannot keep up with the microphone.", "provider_backpressure"));
      socket.send(JSON.stringify({ message_type: "input_audio_chunk", audio_base_64: audio.toString("base64"), commit, sample_rate: sampleRate }));
    }

    const stream: ContinuousTranscriptStream = {
      send(frame) {
        if (state !== "open") return;
        frames.push(frame);
        bytes += frame.length;
        if (bytes < chunkBytes) return;
        sendChunk(Buffer.concat(frames, bytes), false);
        frames = [];
        bytes = 0;
      },
      commit() {
        // A commit needs audio, so end with a little silence when nothing is waiting.
        sendChunk(bytes ? Buffer.concat(frames, bytes) : Buffer.alloc(chunkBytes), true);
        frames = [];
        bytes = 0;
      },
      close() { stop(unavailable("Realtime transcription was closed.", "local_closed"), true); },
    };

    socket.on("message", data => {
      if (state === "closed") return;
      let event: { message_type?: unknown; text?: unknown; turn_probability?: unknown } | null;
      try { event = JSON.parse(data.toString()) as typeof event; } catch { event = null; }
      if (!event || typeof event.message_type !== "string") return stop(unavailable("Realtime transcription returned an invalid response.", "invalid_json"));
      const text = typeof event.text === "string" ? event.text.slice(0, 10_000) : "";
      switch (event.message_type) {
        case "session_started":
          if (state !== "connecting") return;
          state = "open";
          clearTimeout(timeout);
          return resolve(stream);
        case "partial_transcript": {
          const probability = event.turn_probability;
          return callbacks.onPartial(text, typeof probability === "number" && probability >= 0 && probability <= 1 ? probability : null);
        }
        case "committed_transcript":
          return callbacks.onCommitted(text.trim());
        // Nothing was said, or two commits came close together. Neither ends the connection.
        case "insufficient_audio_activity":
        case "commit_throttled":
          return callbacks.onCommitted("");
        default:
          if (!PROVIDER_ERRORS.has(event.message_type)) return;
          console.warn("ElevenLabs realtime STT error", { type: event.message_type });
          stop(unavailable("Realtime transcription is unavailable. Please reconnect.", `provider_${event.message_type}`));
      }
    });
    socket.on("error", () => stop(unavailable("Realtime transcription connection failed.", "socket_error")));
    socket.on("close", code => stop(unavailable("Realtime transcription disconnected. Reconnect to continue.", `socket_close_${code}`)));
  });
}
