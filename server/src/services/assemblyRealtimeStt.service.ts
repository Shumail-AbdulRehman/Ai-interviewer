import { WebSocket } from "ws";
import type { ContinuousTranscriptCallbacks, ContinuousTranscriptStream } from "./elevenLabsRealtimeStt.service.js";

const DEFAULT_ENDPOINT = "wss://streaming.eu.assemblyai.com/v3/ws";
export const DEFAULT_ASSEMBLY_STT_MODEL = "assemblyai-stt-3-7-realtime-agent";
const MAX_PROVIDER_BUFFER = 1024 * 1024;
const CHUNK_MS = 100;
// The service refuses shorter pieces of audio.
const MIN_CHUNK_MS = 50;
// After a lost connection the answer is sent again. Faster than this, the service closes the connection.
const CATCH_UP_EVERY_MS = 60;
const MAX_TERMS = 100;
const MAX_TERM_LENGTH = 50;

/** What the interview is about, so that its technical words are heard correctly. */
export type SpeechHints = { topics: readonly string[]; terms: readonly string[] };

const unavailable = (message: string, reason: string) => Object.assign(new Error(message), { code: "STT_UNAVAILABLE", reason });

/** The service uses one code for a busy minute, a bad key and an empty balance, so only the text tells them apart. */
function refusal(code: unknown, text: string): string {
  if (/too many concurrent/iu.test(text)) return "provider_rate_limited";
  if (/insufficient funds|balance/iu.test(text)) return "provider_quota_exceeded";
  if (code === 1008 || /unauthorized/iu.test(text)) return "provider_auth_error";
  return `provider_error_${typeof code === "number" ? code : "unknown"}`;
}

/** One AssemblyAI connection for a whole interview. In manual mode only `commit` ends an answer. */
export async function openAssemblyStt(
  sampleRate: number,
  callbacks: ContinuousTranscriptCallbacks,
  signal: AbortSignal,
  hints: SpeechHints = { topics: [], terms: [] },
  endpoint = DEFAULT_ENDPOINT,
): Promise<ContinuousTranscriptStream> {
  const apiKey = process.env.ASSEMBLYAI_API_KEY?.trim();
  if (!apiKey) throw Object.assign(new Error("Realtime transcription is not configured."), { code: "STT_NOT_CONFIGURED" });
  if (!(sampleRate >= 8_000 && sampleRate <= 48_000)) throw Object.assign(new Error("This microphone sample rate is not supported. Reconnect with another browser or device."), { code: "BAD_AUDIO_RATE" });
  if (signal.aborted) throw unavailable("Realtime transcription was cancelled.", "aborted");

  const terms = [...new Set(hints.terms.map(term => term.trim()))].filter(term => term && term.length <= MAX_TERM_LENGTH).slice(0, MAX_TERMS);
  const about = hints.topics.slice(0, 7).join(", ").slice(0, 300);
  const url = new URL(endpoint);
  url.search = new URLSearchParams({
    sample_rate: String(sampleRate), encoding: "pcm_s16le", speech_model: process.env.ASSEMBLYAI_STT_MODEL?.trim() || DEFAULT_ASSEMBLY_STT_MODEL, mode: "manual",
    language_codes: JSON.stringify(["ur", "en"]),
    prompt: `Spoken university exam in Urdu and English${about ? ` about ${about}` : ""}.`,
    ...(terms.length ? { keyterms_prompt: JSON.stringify(terms) } : {}),
  }).toString();

  const bytesFor = (ms: number) => Math.round(sampleRate * ms / 1_000) * 2;
  const chunkBytes = bytesFor(CHUNK_MS);
  const socket = new WebSocket(url, { headers: { Authorization: apiKey }, handshakeTimeout: 8_000 });
  let state: "connecting" | "open" | "closed" = "connecting";
  let frames: Buffer[] = [];
  let bytes = 0;
  const queue: (Buffer | "commit")[] = [];
  let pump: ReturnType<typeof setTimeout> | undefined;
  let lastSentAt = 0;
  // Turns that the service ended by itself, after a long silence, still belong to the answer.
  let ended: string[] = [];
  let committing = 0;

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => stop(unavailable("Realtime transcription took too long to connect.", "connect_timeout")), 8_000);
    const onAbort = () => stop(unavailable("Realtime transcription was cancelled.", "aborted"), true);
    signal.addEventListener("abort", onAbort, { once: true });

    function stop(cause: Error, silent = false) {
      if (state === "closed") return;
      const before = state;
      state = "closed";
      clearTimeout(timeout);
      clearTimeout(pump);
      signal.removeEventListener("abort", onAbort);
      frames = [];
      queue.length = 0;
      // Open time is billed, so say goodbye instead of only dropping the connection.
      if (silent && before === "open" && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: "Terminate" }));
        socket.close();
        setTimeout(() => socket.terminate(), 2_000).unref();
      } else socket.terminate();
      if (before === "connecting") reject(cause);
      else if (!silent) callbacks.onError(cause);
    }

    function flush() {
      pump = undefined;
      while (state === "open" && socket.readyState === WebSocket.OPEN && queue.length) {
        const next = queue[0];
        if (next !== "commit") {
          const wait = lastSentAt + CATCH_UP_EVERY_MS - Date.now();
          if (wait > 0) {
            pump = setTimeout(flush, wait);
            return;
          }
          if (socket.bufferedAmount > MAX_PROVIDER_BUFFER) return stop(unavailable("Realtime transcription cannot keep up with the microphone.", "provider_backpressure"));
          lastSentAt = Date.now();
        }
        queue.shift();
        socket.send(next === "commit" ? JSON.stringify({ type: "ForceEndpoint" }) : next);
      }
    }

    function enqueue(item: Buffer | "commit") {
      queue.push(item);
      if (!pump) flush();
    }

    const stream: ContinuousTranscriptStream = {
      send(frame) {
        if (state !== "open") return;
        frames.push(frame);
        bytes += frame.length;
        if (bytes < chunkBytes) return;
        const audio = Buffer.concat(frames, bytes);
        let offset = 0;
        for (; offset + chunkBytes <= audio.length; offset += chunkBytes) enqueue(audio.subarray(offset, offset + chunkBytes));
        // A short rest waits for the next frame, because the service refuses very short pieces.
        bytes = audio.length - offset;
        frames = bytes ? [audio.subarray(offset)] : [];
      },
      commit() {
        if (state !== "open") return;
        if (bytes) enqueue(Buffer.concat([...frames, Buffer.alloc(Math.max(0, bytesFor(MIN_CHUNK_MS) - bytes))]));
        frames = [];
        bytes = 0;
        committing++;
        enqueue("commit");
      },
      close() { stop(unavailable("Realtime transcription was closed.", "local_closed"), true); },
    };

    const answer = (current: string) => [...ended, current].map(part => part.trim()).filter(Boolean).join(" ").slice(0, 10_000);

    socket.on("message", data => {
      if (state === "closed") return;
      let event: { type?: unknown; transcript?: unknown; end_of_turn?: unknown; error?: unknown; error_code?: unknown } | null;
      try { event = JSON.parse(data.toString()) as typeof event; } catch { event = null; }
      if (!event || typeof event !== "object") return stop(unavailable("Realtime transcription returned an invalid response.", "invalid_json"));
      if (event.type === "Begin") {
        if (state !== "connecting") return;
        state = "open";
        clearTimeout(timeout);
        return resolve(stream);
      }
      if (event.type === "Error" || event.error) {
        const reason = refusal(event.error_code, typeof event.error === "string" ? event.error : "");
        console.warn("AssemblyAI realtime STT error", { reason, detail: typeof event.error === "string" ? event.error.slice(0, 200) : undefined });
        return stop(unavailable("Realtime transcription is unavailable. Please reconnect.", reason));
      }
      if (event.type !== "Turn") return;
      const text = typeof event.transcript === "string" ? event.transcript : "";
      if (event.end_of_turn !== true) return callbacks.onPartial(answer(text), null);
      if (committing) {
        committing--;
        const final = answer(text);
        ended = [];
        return callbacks.onCommitted(final);
      }
      if (text.trim()) ended.push(text);
      callbacks.onPartial(answer(""), null);
    });
    socket.on("error", () => stop(unavailable("Realtime transcription connection failed.", "socket_error")));
    socket.on("close", (code, why) => stop(unavailable("Realtime transcription disconnected. Reconnect to continue.",
      code === 1008 ? refusal(code, why.toString()) : `socket_close_${code}`)));
  });
}
