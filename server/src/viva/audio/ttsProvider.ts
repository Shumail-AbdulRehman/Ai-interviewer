import type WebSocket from "ws";

const FORMAT = "mp3_44100_64";
export const DEFAULT_TTS_MODEL = "eleven_v3_conversational";
export const DEFAULT_TTS_LANGUAGE_CODE = "ur";
export const DEFAULT_TTS_VOICE_SETTINGS = { stability: 0.5, similarity_boost: 0.75, style: 0, speed: 1 } as const;
const FIRST_AUDIO_TIMEOUT_MS = 2_000;
const FIRST_CHUNK_WORDS = 12;
const TEXT_NORMALIZATION = "auto";

const flashLanguages = "en ja zh de hi fr ko pt it es id nl tr fil pl sv bg ro ar cs el fi hr ms sk da ta uk ru hu no vi";
const v3Languages = "af ar hy as az be bn bs bg my ca ceb ny hr cs da nl en et fil fi fr gl de el gu ha he hi hu is id it ja kn kk ky ko lv ln lt lb mk ms ml mr ne no ps fa pl pt pa ro ru sr sd sk sl so es sw sv tl ta te th tr uk ur uz vi cy yo";
const v4Languages = "ace af am gcf ar hy as az ban eu be bn bs bg my yue ca ceb hr cs da doi nl en et fo fil fi fr ff gl ka de el gu ha he hi hu is id ga it ja jv kn ks kk km ko ckb lo lv ln lt lb mk ms ml mt zh mi mr mn ne no or oc ps fa pl pt pa ro ru sr sn sd si sk sl so es su sw sv tg ta te th bo ti ts tn tr tk uk ur ug uz vi cy wo yo za zu";

export type TtsErrorCode = "TTS_NOT_CONFIGURED" | "TTS_INVALID_TEXT" | "TTS_PROVIDER_ERROR" | "TTS_TIMEOUT";
export type TtsError = Error & { code: TtsErrorCode };

export type TtsVoiceSettings = { [Key in keyof typeof DEFAULT_TTS_VOICE_SETTINGS]: number };
export type TtsVoiceProfile = {
  voiceId: string;
  modelId: string;
  voiceSettings: TtsVoiceSettings;
  languageCode: string;
};

type TtsSocket = {
  on(event: "open" | "close" | "error", listener: () => void): void;
  on(event: "message", listener: (data: WebSocket.RawData) => void): void;
  send(data: string, callback: (error?: Error) => void): void;
  close(): void;
};

export type TtsProviderDeps = {
  apiKey: string;
  voiceId: string;
  modelId?: string;
  voiceSettings?: TtsVoiceSettings;
  languageCode?: string;
  fetch: typeof fetch;
  WebSocket: new (url: URL, options: WebSocket.ClientOptions) => TtsSocket;
  now(): Date;
  logger: Pick<Console, "info" | "error">;
};

type TtsOptions = { signal?: AbortSignal };

export type TtsStream = {
  pushText(chunk: string): void;
  finish(): void;
  onAudio(cb: (audio: Buffer) => void): void;
  onDone(cb: () => void): void;
  onError(cb: (error: TtsError) => void): void;
  cancel(): void;
};

export type TtsProvider = {
  synthesize(text: string, options?: TtsOptions): Promise<{
    audio: Buffer;
    format: typeof FORMAT;
    durationMs: number | null;
  }>;
  openStream(options?: TtsOptions): TtsStream;
};

export function ttsError(code: TtsErrorCode, message: string): TtsError {
  return Object.assign(new Error(message), { code });
}

export function normalizeText(text: string): string {
  return text
    .replace(/^[ \t]*(?:#{1,6}[ \t]+|>+[ \t]*|[-+*][ \t]+)/gm, "")
    .replace(/!?\[([^\]\n]+)\]\([^\s)]+\)/g, "$1")
    .replace(/\x60{3,}[^\S\n]*[\w-]*[^\S\n]*\n/g, "")
    .replace(/[*\x60]|~~/g, "")
    .replace(/(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}_])/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function supportedLanguage(modelId: string, language: string): string | undefined {
  const languages = modelId.startsWith("eleven_v4") ? v4Languages
    : modelId.startsWith("eleven_v3") ? v3Languages
    : ["eleven_flash_v2_5", "eleven_turbo_v2_5"].includes(modelId) ? flashLanguages
    : ["eleven_flash_v2", "eleven_turbo_v2"].includes(modelId) ? "en"
    : "";
  return language && languages.split(" ").includes(language) ? language : undefined;
}

export function createTtsProvider(deps: TtsProviderDeps): TtsProvider {
  const { apiKey, voiceId, modelId = DEFAULT_TTS_MODEL, voiceSettings = DEFAULT_TTS_VOICE_SETTINGS, logger } = deps;
  if (!voiceId.trim()) throw ttsError("TTS_NOT_CONFIGURED", "Set ELEVENLABS_VOICE_ID to use Viva text to speech.");
  if (!apiKey.trim()) throw ttsError("TTS_NOT_CONFIGURED", "Set ELEVENLABS_API_KEY to use Viva text to speech.");

  const dialogue = modelId.startsWith("eleven_v3") || modelId.startsWith("eleven_v4");
  const voicePath = dialogue ? "api.elevenlabs.io/v1/text-to-dialogue"
    : `api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`;
  const headers = { "xi-api-key": apiKey };
  const languageCode = supportedLanguage(modelId, deps.languageCode ?? DEFAULT_TTS_LANGUAGE_CODE);
  const { stability, similarity_boost } = voiceSettings;

  function providerError(operation: "synthesize" | "stream", message: string, status?: number): TtsError {
    const error = ttsError("TTS_PROVIDER_ERROR", message);
    logger.error("ElevenLabs TTS failed", { code: error.code, operation, status });
    return error;
  }

  async function synthesize(text: string, { signal }: TtsOptions = {}): ReturnType<TtsProvider["synthesize"]> {
    signal?.throwIfAborted();
    const normalized = normalizeText(text);
    if (!normalized) throw ttsError("TTS_INVALID_TEXT", "Text to speech requires nonempty text.");

    const url = new URL(`https://${voicePath}`);
    url.searchParams.set("output_format", FORMAT);
    let response: Response;
    try {
      response = await deps.fetch(url, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json", accept: "audio/mpeg" },
        body: JSON.stringify({
          model_id: modelId,
          language_code: languageCode,
          apply_text_normalization: TEXT_NORMALIZATION,
          ...(dialogue
            ? { inputs: [{ text: normalized, voice_id: voiceId }], settings: { stability, similarity: similarity_boost } }
            : { text: normalized, voice_settings: voiceSettings }),
        }),
        signal,
      });
    } catch {
      signal?.throwIfAborted();
      throw providerError("synthesize", "ElevenLabs TTS request failed.");
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      signal?.throwIfAborted();
      throw providerError("synthesize", "ElevenLabs TTS request was rejected.", response.status);
    }

    let audio: Buffer;
    try {
      audio = Buffer.from(await response.arrayBuffer());
    } catch {
      signal?.throwIfAborted();
      throw providerError("synthesize", "Could not read ElevenLabs TTS audio.");
    }
    signal?.throwIfAborted();
    if (!audio.length) throw providerError("synthesize", "ElevenLabs TTS returned empty audio.");
    return { audio, format: FORMAT, durationMs: null };
  }

  function openStream({ signal }: TtsOptions = {}): TtsStream {
    const pending: object[] = [];
    const firstWords: string[] = [];
    let socket: TtsSocket | undefined;
    let ready = false;
    let closed = false;
    let finished = false;
    let started = false;
    let hasAudio = false;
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
      pending.length = 0;
      firstWords.length = 0;
      audioCallback = doneCallback = errorCallback = undefined;
      socket?.close();
    }

    function fail(error: TtsError) {
      const notify = errorCallback;
      cancel();
      notify?.(error);
    }

    function streamFailed(message: string) {
      if (!closed) fail(providerError("stream", message));
    }

    function send(frame: object) {
      if (closed) return;
      try {
        socket?.send(JSON.stringify(frame), error => {
          if (error) streamFailed("Could not send text to ElevenLabs TTS.");
        });
      } catch {
        streamFailed("Could not send text to ElevenLabs TTS.");
      }
    }

    function enqueue(frame: object) {
      if (ready) send(frame);
      else pending.push(frame);
    }

    function sendText(text: string, flush = false) {
      enqueue({
        ...(dialogue ? { inputs: [{ text: `${text} `, voice_id: voiceId }] } : { text: `${text} ` }),
        ...(flush ? { flush: true } : {}),
      });
    }

    function flushFirstWords() {
      started = true;
      sendText(firstWords.join(" "), true);
      firstWords.length = 0;
    }

    if (signal?.aborted) {
      cancel();
    } else {
      const url = new URL(`wss://${voicePath}/stream-input`);
      url.searchParams.set("model_id", modelId);
      url.searchParams.set("output_format", FORMAT);
      url.searchParams.set("apply_text_normalization", TEXT_NORMALIZATION);
      if (languageCode) url.searchParams.set("language_code", languageCode);
      socket = new deps.WebSocket(url, { headers, handshakeTimeout: FIRST_AUDIO_TIMEOUT_MS });
      signal?.addEventListener("abort", cancel, { once: true });

      socket.on("open", () => {
        if (closed) return;
        ready = true;
        send(dialogue ? { voices: [voiceId], voice_settings: { stability, similarity_boost } }
          : { text: " ", voice_settings: voiceSettings });
        for (const frame of pending) send(frame);
        pending.length = 0;
      });
      socket.on("error", () => streamFailed("ElevenLabs TTS WebSocket failed."));
      socket.on("close", () => streamFailed("ElevenLabs TTS closed before completing the stream."));
      socket.on("message", (raw: WebSocket.RawData) => {
        if (closed) return;
        let message: { audio?: unknown; isFinal?: unknown; is_final?: unknown; error?: unknown; message?: unknown };
        try {
          const bytes = Array.isArray(raw) ? Buffer.concat(raw) : Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
          message = JSON.parse(bytes.toString("utf8"));
          if (!message || typeof message !== "object" || Array.isArray(message)) throw new Error();
        } catch {
          streamFailed("ElevenLabs TTS returned a malformed message.");
          return;
        }
        if (message.error || message.message) {
          streamFailed("ElevenLabs TTS rejected the stream.");
          return;
        }
        if (firstPushAt !== undefined && typeof message.audio === "string" && message.audio) {
          const audio = Buffer.from(message.audio, "base64");
          if (audio.length) {
            if (!hasAudio) {
              hasAudio = true;
              clearTimeout(timer);
              logger.info("ElevenLabs TTS first audio", { elapsedMs: deps.now().getTime() - firstPushAt });
            }
            audioCallback?.(audio);
          }
        }
        if (closed || !finished || (message.isFinal !== true && message.is_final !== true)) return;
        if (started && !hasAudio) {
          streamFailed("ElevenLabs TTS completed without audio.");
          return;
        }
        const notify = doneCallback;
        cancel();
        notify?.();
      });
    }

    return {
      pushText(chunk) {
        if (closed || finished) return;
        if (firstPushAt === undefined) {
          firstPushAt = deps.now().getTime();
          timer = setTimeout(() => {
            const error = ttsError("TTS_TIMEOUT", "ElevenLabs TTS did not send first audio within 2 seconds.");
            logger.error("ElevenLabs TTS failed", { code: error.code, operation: "stream" });
            fail(error);
          }, FIRST_AUDIO_TIMEOUT_MS);
        }
        const text = normalizeText(chunk);
        if (!text) return;
        if (started) {
          sendText(text);
          return;
        }
        const words = text.split(" ");
        for (const [index, word] of words.entries()) {
          firstWords.push(word);
          if (firstWords.length < FIRST_CHUNK_WORDS && !/[.!?۔؟]["'”’\])]*$/u.test(word)) continue;
          flushFirstWords();
          if (!closed && index + 1 < words.length) sendText(words.slice(index + 1).join(" "));
          break;
        }
      },
      finish() {
        if (closed || finished) return;
        finished = true;
        if (firstWords.length) flushFirstWords();
        if (!closed) enqueue(dialogue ? { close_socket: true } : { text: "" });
      },
      onAudio(cb) {
        if (!closed) audioCallback = cb;
      },
      onDone(cb) {
        if (!closed) doneCallback = cb;
      },
      onError(cb) {
        if (!closed) errorCallback = cb;
      },
      cancel,
    };
  }

  return { synthesize, openStream };
}
