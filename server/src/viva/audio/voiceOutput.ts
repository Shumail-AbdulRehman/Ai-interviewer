import {
  phraseText, phraseVariants, type ExaminerGender, type ExaminerLanguageMode, type PhraseFamily, type SpokenLanguage,
} from "./phrases.js";
import type { GuideSpeechScript } from "../guide/guidePrompt.js";
import { replayEvent } from "../live/replayEvent.js";
import type { TtsError, TtsProvider, TtsStream } from "./ttsProvider.js";

const MAX_FRAME_BYTES = 32 * 1024;
export const MP3_BYTES_PER_MS = 8; // mp3_44100_64
const PLAYBACK_GRACE_MS = 3_000;
const STREAM_TIMEOUT_MS = 15_000;
const ACK_TIMEOUT_MS = 300;
const NAME_TIMEOUT_MS = 2_000;

type AudioKind = "ack" | "prepared" | "stream";

export type PlaybackOnset = {
  kind: AudioKind;
  receivedAt: number;
  speechToOnsetMs?: number;
};

export type VoiceOutputFrame =
  | { type: "audio.start"; audioId: string; kind: AudioKind }
  | { type: "audio.end"; audioId: string }
  | Buffer;

export type VoiceOutputTiming = {
  firstAudioSentAt?: number;
  fallbackUsed: boolean;
  fallbackSource?: { audioId: string } | { clipKey: string };
};

type QuestionFallback = {
  currentAudioId?: string;
  currentClipKey?: string;
  easierClipKey?: string;
  /** Speech that was prepared before the answer was certain. It brings its own text. */
  ahead?: SpeechAhead;
  /** Called once, just before the first audio is sent. */
  onStart?: (audioId: string) => void;
};

export type SpeechAhead = { open(): void; pushText(text: string): void; finish(): void; cancel(): void; stream: TtsStream };

export type VoiceOutputDeps = {
  send(frame: VoiceOutputFrame): void | Promise<void>;
  tts: Pick<TtsProvider, "openStream"> & Partial<Pick<TtsProvider, "synthesize">>;
  clips: ReadonlyMap<string, Buffer>;
  now(): Date;
  logger: Pick<Console, "warn" | "error">;
  examinerLanguage?: ExaminerLanguageMode;
  gender?: ExaminerGender;
  script?: GuideSpeechScript;
  /** How fast the browser plays. Below 1 a clip lasts longer. */
  speechRate?: number;
};

type Playback = {
  kind: AudioKind;
  timing: VoiceOutputTiming;
  onset?: PlaybackOnset;
  played: Promise<number | undefined>;
  resolvePlayed?: (at: number | undefined) => void;
  canAcknowledge: boolean;
  timer?: ReturnType<typeof setTimeout>;
};

type AudioItem = {
  audioId: string;
  playback: Playback;
  chunks: Buffer[];
  bytesSent: number;
  started: boolean;
  done: boolean;
  sent: Promise<VoiceOutputTiming>;
  resolveSent: (timing: VoiceOutputTiming) => void;
  onStart?: (audioId: string) => void;
  stopStream?: () => void;
};

export function createVoiceOutput({
  send, tts, clips, now, logger, examinerLanguage = "english", gender = "neutral", script = "roman", speechRate = 1,
}: VoiceOutputDeps) {
  const queue: AudioItem[] = [];
  const playbackById = new Map<string, Playback>();
  let nextId = 0;
  const phraseIndices = new Map<PhraseFamily, number>();
  const namedClips = new Map<string, { text: string; audio: Buffer }>();
  let namePreparation: Promise<void> | undefined;
  let lastQuestion: { audioId: string; audio: Buffer } | undefined;
  let draining = false;

  function outputLanguage(language: SpokenLanguage): SpokenLanguage {
    return examinerLanguage === "english" ? "en" : language;
  }

  function nextPhrase(family: PhraseFamily, language: SpokenLanguage = "en") {
    const choices = phraseVariants(family, outputLanguage(language), script, gender);
    const index = phraseIndices.get(family) ?? 0;
    const phrase = choices[index];
    phraseIndices.set(family, (index + 1) % choices.length);
    return { key: phrase.key, text: namedClips.get(phrase.key)?.text ?? phraseText(phrase) };
  }

  function prepareNamePhrases(name: string, sessionSignal?: AbortSignal): Promise<void> {
    if (namePreparation) return namePreparation;
    const firstName = name.trim().split(/\s+/u)[0];
    const synthesize = tts.synthesize?.bind(tts);
    if (!firstName || !synthesize) return Promise.resolve();

    const languages: SpokenLanguage[] = examinerLanguage === "urdu_mix" ? ["en", "ur"] : ["en"];
    const timeout = AbortSignal.timeout(NAME_TIMEOUT_MS);
    const signal = sessionSignal ? AbortSignal.any([sessionSignal, timeout]) : timeout;
    namePreparation = Promise.all(languages.flatMap(language => (["greeting", "closing"] as const).map(async family => {
      const [phrase] = phraseVariants(family, language, script, gender);
      const text = phraseText(phrase, firstName);
      try {
        const { audio } = await synthesize(text, { signal });
        if (audio.length && !signal.aborted) namedClips.set(phrase.key, { text, audio });
      } catch {
        if (!sessionSignal?.aborted) logger.warn("Viva named audio unavailable", { family, language });
      }
    }))).then(() => undefined);
    return namePreparation;
  }

  function makeItem(kind: AudioKind): AudioItem {
    const audioId = `audio-${++nextId}`;
    let resolvePlayed!: Playback["resolvePlayed"];
    const played = new Promise<number | undefined>(resolve => { resolvePlayed = resolve; });
    const playback = { kind, timing: { fallbackUsed: false }, played, resolvePlayed, canAcknowledge: false };
    let resolveSent!: AudioItem["resolveSent"];
    const sent = new Promise<VoiceOutputTiming>(resolve => { resolveSent = resolve; });
    playbackById.set(audioId, playback);
    return { audioId, playback, chunks: [], bytesSent: 0, started: false, done: false, sent, resolveSent };
  }

  function settlePlayback(playback: Playback, at?: number) {
    clearTimeout(playback.timer);
    playback.resolvePlayed?.(at);
    playback.resolvePlayed = undefined;
  }

  function cancelAll() {
    for (const item of queue.splice(0)) {
      item.stopStream?.();
      item.chunks.length = 0;
      item.resolveSent({ ...item.playback.timing });
    }
    for (const playback of playbackById.values()) settlePlayback(playback);
  }

  async function drain() {
    if (draining) return;
    draining = true;
    try {
      for (let item = queue[0]; item; item = queue[0]) {
        const { audioId, playback } = item;
        const chunk = item.chunks.shift();
        if (chunk) {
          if (!item.started) {
            item.started = true;
            item.onStart?.(audioId);
            if (queue[0] !== item || !playback.resolvePlayed) continue;
            await send({ type: "audio.start", audioId, kind: playback.kind });
            if (queue[0] !== item || !playback.resolvePlayed) continue;
          }
          const sentAt = item.bytesSent === 0 ? now().getTime() : undefined;
          const pending = send(chunk);
          playback.timing.firstAudioSentAt ??= sentAt;
          item.bytesSent += chunk.length;
          await pending;
          continue;
        }
        if (!item.done) break;
        if (item.started) {
          playback.canAcknowledge = true;
          await send({ type: "audio.end", audioId });
          if (queue[0] !== item) continue;
        }
        if (!item.bytesSent) settlePlayback(playback);
        if (playback.resolvePlayed) {
          const durationMs = Math.ceil(item.bytesSent / MP3_BYTES_PER_MS / speechRate);
          playback.timer = setTimeout(() => settlePlayback(playback), durationMs + PLAYBACK_GRACE_MS);
        }
        queue.shift();
        item.resolveSent({ ...playback.timing });
      }
    } catch {
      logger.error("Viva audio frame send failed");
      cancelAll();
    } finally {
      draining = false;
    }
  }

  function addAudio(item: AudioItem, audio: Buffer) {
    for (let offset = 0; offset < audio.length; offset += MAX_FRAME_BYTES) {
      item.chunks.push(audio.subarray(offset, offset + MAX_FRAME_BYTES));
    }
  }

  function addClip(item: AudioItem, key: string) {
    const audio = namedClips.get(key)?.audio ?? clips.get(key);
    if (audio?.length) addAudio(item, audio);
    else logger.warn("Viva prepared audio unavailable", { key });
  }

  function playClip(key: string) {
    const item = makeItem(key.startsWith("ack_") ? "ack" : "prepared");
    addClip(item, key);
    item.done = true;
    queue.push(item);
    void drain();
    return item.audioId;
  }

  function streamSpeech(kind: "stream" | "ack", fallback: () => {
    audio?: Buffer;
    source?: VoiceOutputTiming["fallbackSource"];
  }, onStart?: AudioItem["onStart"], ahead?: SpeechAhead) {
    const item = makeItem(kind);
    item.onStart = onStart;
    queue.push(item);
    let stream: TtsStream | undefined;
    let inputFinished = false;
    const parts: Buffer[] = [];
    const deadline = kind === "ack"
      ? setTimeout(() => fail("ACK_TIMEOUT"), ACK_TIMEOUT_MS)
      : setTimeout(() => fail("STREAM_TIMEOUT"), STREAM_TIMEOUT_MS);

    function complete() {
      item.done = true;
      clearTimeout(deadline);
    }

    item.stopStream = () => {
      if (item.done) return;
      complete();
      stream?.cancel();
    };

    function fail(code: string) {
      if (item.done) return;
      item.stopStream?.();
      logger.warn("Viva TTS stream failed", { audioId: item.audioId, code });
      if (!item.started) {
        item.chunks.length = 0;
        if (kind === "stream") item.playback.kind = "prepared";
        item.playback.timing.fallbackUsed = true;
        const { audio, source } = fallback();
        if (source) item.playback.timing.fallbackSource = source;
        if (audio?.length) {
          addAudio(item, audio);
          if (kind === "stream") rememberQuestion([audio]);
        } else {
          logger.warn("Viva fallback audio unavailable", { audioId: item.audioId, kind });
        }
      }
      void drain();
    }

    function rememberQuestion(audio: Buffer[]) {
      void item.sent.then(timing => {
        if (timing.firstAudioSentAt !== undefined && item.playback.canAcknowledge) {
          lastQuestion = { audioId: item.audioId, audio: Buffer.concat(audio) };
        }
      });
    }

    try {
      stream = ahead?.stream ?? tts.openStream();
      stream.onError(error => fail(error.code));
      // Speech prepared ahead can already be complete, and it replays its audio before its end.
      stream.onAudio(audio => {
        if (item.done || !audio.length) return;
        parts.push(audio);
        if (kind === "stream") {
          addAudio(item, audio);
          void drain();
        }
      });
      stream.onDone(() => {
        if (item.done) return;
        if (parts.length === 0) return fail("EMPTY_AUDIO");
        complete();
        if (kind === "stream") rememberQuestion(parts);
        else for (const part of parts) addAudio(item, part);
        void drain();
      });
    } catch {
      fail("TTS_PROVIDER_ERROR");
    }

    return {
      audioId: item.audioId,
      pushText(text: string) {
        if (inputFinished || item.done) return;
        try {
          stream?.pushText(text);
        } catch {
          fail("TTS_PROVIDER_ERROR");
        }
      },
      finish() {
        if (!inputFinished && !item.done) {
          inputFinished = true;
          try {
            stream?.finish();
          } catch {
            fail("TTS_PROVIDER_ERROR");
          }
        }
        return item.sent;
      },
      cancel() {
        item.stopStream?.();
        item.chunks.length = 0;
        settlePlayback(item.playback);
        void drain();
      },
    };
  }

  function startStream(question?: QuestionFallback) {
    return streamSpeech("stream", () => {
      // The existing socket still calls the argument-less API until spec 53.
      if (!question) return { audio: clips.get("generic_probe_why") };
      if (lastQuestion && lastQuestion.audioId === question.currentAudioId) {
        return { audio: lastQuestion.audio, source: { audioId: lastQuestion.audioId } };
      }
      for (const key of [question.currentClipKey, question.easierClipKey]) {
        if (key === undefined) continue;
        const audio = clips.get(key);
        if (audio?.length) return { audio, source: { clipKey: key } };
      }
      return {};
    }, question?.onStart, question?.ahead);
  }

  /** Turn text into speech without playing it yet. Nothing is heard until a stream takes it over. */
  function prepareSpeech(): SpeechAhead {
    const audio = replayEvent<Buffer>();
    const done = replayEvent<void>();
    const errors = replayEvent<TtsError>();
    let source: TtsStream | undefined;
    let cancelled = false;
    function attempt(action: () => void) {
      if (cancelled) return;
      try { action(); } catch { errors.emit(Object.assign(new Error("Speech could not be prepared."), { code: "TTS_PROVIDER_ERROR" as const })); }
    }
    function cancel() {
      if (cancelled) return;
      cancelled = true;
      source?.cancel();
    }
    function connect() {
      if (source) return source;
      source = tts.openStream();
      source.onAudio(audio.emit);
      source.onDone(() => done.emit());
      source.onError(errors.emit);
      return source;
    }
    return {
      /** Connect before there is any text, to save the time later. */
      open() { attempt(connect); },
      pushText(text) { attempt(() => connect().pushText(text)); },
      finish() { attempt(() => source?.finish()); },
      cancel,
      stream: {
        pushText() {}, finish() {}, cancel,
        onAudio: audio.subscribe, onDone: done.subscribe, onError: errors.subscribe,
      },
    };
  }

  function nextAck() {
    return nextPhrase("ack").key;
  }

  function playAck(generatedAck?: string, language?: SpokenLanguage) {
    const prepared = () => nextPhrase("ack", language).key;
    if (!generatedAck?.trim()) return playClip(prepared());

    const output = streamSpeech("ack", () => ({ audio: clips.get(prepared()) }));
    output.pushText(generatedAck);
    void output.finish();
    return output.audioId;
  }

  function getTiming(audioId: string): VoiceOutputTiming | undefined {
    const playback = playbackById.get(audioId);
    return playback && { ...playback.timing };
  }

  function waitPlayed(audioId: string): Promise<number | undefined> {
    return playbackById.get(audioId)?.played ?? Promise.resolve(undefined);
  }

  function notePlayed(audioId: string) {
    const playback = playbackById.get(audioId);
    if (playback?.canAcknowledge && playback.resolvePlayed) settlePlayback(playback, now().getTime());
  }

  function noteStarted(audioId: string, speechToOnsetMs?: number) {
    const playback = playbackById.get(audioId);
    if (!playback?.resolvePlayed || playback.onset || playback.timing.firstAudioSentAt === undefined) return;
    playback.onset = { kind: playback.kind, receivedAt: now().getTime() };
    if (speechToOnsetMs !== undefined) playback.onset.speechToOnsetMs = speechToOnsetMs;
  }

  function getOnset(audioId: string | undefined) {
    return audioId === undefined ? undefined : playbackById.get(audioId)?.onset;
  }

  return {
    playClip, startStream, prepareSpeech, playAck, nextPhrase, prepareNamePhrases,
    cancelAll, getTiming, waitPlayed, notePlayed, noteStarted, getOnset, nextAck,
  };
}
