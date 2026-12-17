import { MP3_BYTES_PER_MS, type VoiceOutputFrame } from "../audio/voiceOutput.js";
import { speechWav } from "./speechWav.js";

// The storage service limits one file to 10 MB. Four minutes at 16 kHz is under 8 MB.
const MAX_PIECE_MS = 4 * 60_000;
// All interviews together. Slow uploads must not fill the memory of a small server.
const MAX_WAITING_BYTES = 32 * 1024 * 1024;
const RETRY_DELAYS_MS = [2_000, 10_000];

export type RecordedPiece = {
  speaker: "USER" | "ASSISTANT";
  messageSequence: number | null;
  startMs: number;
  durationMs: number;
  mimeType: "audio/wav" | "audio/mpeg";
  audio: Buffer;
};

/** Stores one piece of sound and returns its ID. */
export type RecordingStore = {
  save(piece: RecordedPiece): Promise<string>;
  /** The transcript line became known after the piece was stored. */
  setLine(id: string, messageSequence: number): Promise<void>;
};

type Deps = {
  store: RecordingStore;
  /** Sound that waits to be stored, shared by every interview of this server. */
  waiting: { bytes: number };
  sampleRate: number;
  startedAt: Date;
  now(): Date;
  wait(ms: number): Promise<void>;
  logger: Pick<Console, "error">;
};

type Speech = { startMs: number; frames: Buffer[]; bytes: number };
type Clip = { startMs: number; chunks: Buffer[]; line?: number; storedId?: string };

/**
 * Keeps the sound of both speakers as small pieces, in the order they were heard. Storing happens in the background,
 * and no problem here may reach the interview.
 */
export function createRecorder({ store, waiting, sampleRate, startedAt, now, wait, logger }: Deps) {
  const maxPieceBytes = Math.floor(sampleRate * MAX_PIECE_MS / 1_000) * 2;
  let speech: Speech[] = [];
  /** False once the examiner has spoken after the student's last words. */
  let speechOpen = false;
  const clips = new Map<string, Clip>();
  let incoming: { audioId: string; clip: Clip } | undefined;
  let lastStart = -1;
  let queue = Promise.resolve();

  /** Pieces are played in the order of their start, so no two may start together. */
  function startMs() {
    lastStart = Math.max(lastStart + 1, now().getTime() - startedAt.getTime());
    return lastStart;
  }

  async function attempt<T>(work: () => Promise<T>): Promise<T | undefined> {
    for (let tries = 0; ; tries++) {
      try {
        return await work();
      } catch (error) {
        const delay = RETRY_DELAYS_MS[tries];
        if (delay === undefined) {
          logger.error("Viva recording piece lost", { reason: error instanceof Error ? error.name : "unknown" });
          return undefined;
        }
        await wait(delay);
      }
    }
  }

  function keep(bytes: number, piece: () => RecordedPiece, stored?: (id: string) => void) {
    if (waiting.bytes + bytes > MAX_WAITING_BYTES) {
      logger.error("Viva recording piece dropped", { reason: "too_many_waiting" });
      return;
    }
    waiting.bytes += bytes;
    queue = queue.then(async () => {
      const id = await attempt(() => store.save(piece()));
      if (id !== undefined) stored?.(id);
    }).catch(() => undefined).finally(() => { waiting.bytes -= bytes; });
  }

  function setLine(clip: Clip) {
    const { storedId, line } = clip;
    if (storedId === undefined || line === undefined) return;
    queue = queue.then(async () => { await attempt(() => store.setLine(storedId, line)); });
  }

  return {
    /** Microphone sound that belongs to the open answer. */
    student(frame: Buffer) {
      let piece = speech.at(-1);
      if (!piece || !speechOpen || piece.bytes + frame.length > maxPieceBytes) {
        piece = { startMs: startMs(), frames: [], bytes: 0 };
        speech.push(piece);
        speechOpen = true;
      }
      piece.frames.push(frame);
      piece.bytes += frame.length;
    },
    /** A new answer begins. Sound that never became a transcript line is dropped. */
    startAnswer() { speech = []; },
    /** The open answer became this line of the transcript. */
    answer(messageSequence: number) {
      const pieces = speech;
      speech = [];
      for (const { startMs, frames, bytes } of pieces) {
        keep(bytes, () => ({
          speaker: "USER", messageSequence, startMs, durationMs: Math.round(bytes / 2 / sampleRate * 1_000),
          mimeType: "audio/wav", audio: speechWav(frames, sampleRate),
        }));
      }
    },
    /** Everything sent to the browser passes here. Only the examiner's sound is kept. */
    sent(frame: VoiceOutputFrame | { type: string }) {
      if (Buffer.isBuffer(frame)) {
        incoming?.clip.chunks.push(frame);
      } else if (frame.type === "audio.start" && "audioId" in frame) {
        const clip: Clip = clips.get(frame.audioId) ?? { startMs: 0, chunks: [] };
        clip.startMs = startMs();
        clips.set(frame.audioId, clip);
        incoming = { audioId: frame.audioId, clip };
        speechOpen = false;
      } else if (frame.type === "audio.end" && "audioId" in frame && incoming?.audioId === frame.audioId) {
        const { clip } = incoming;
        incoming = undefined;
        const audio = Buffer.concat(clip.chunks);
        clip.chunks = [];
        let storedLine: number | undefined;
        if (audio.length) keep(audio.length, () => {
          storedLine = clip.line;
          return {
            speaker: "ASSISTANT", messageSequence: storedLine ?? null, startMs: clip.startMs,
            durationMs: Math.ceil(audio.length / MP3_BYTES_PER_MS), mimeType: "audio/mpeg", audio,
          };
        }, id => {
          clip.storedId = id;
          // The line can become known while the piece is being stored.
          if (clip.line !== storedLine) setLine(clip);
        });
      }
    },
    /** Says which transcript line this clip speaks, before or after it is sent. */
    line(messageSequence: number, audioId: string) {
      const clip: Clip = clips.get(audioId) ?? { startMs: 0, chunks: [] };
      clip.line = messageSequence;
      clips.set(audioId, clip);
      setLine(clip);
    },
    /** Resolves when everything so far is stored or given up. */
    settled: () => queue,
  };
}

export type InterviewRecorder = ReturnType<typeof createRecorder>;
