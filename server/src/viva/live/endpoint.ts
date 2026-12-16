import type { AnswerEnding } from "../contracts/coverage.js";
import { endsUnfinished } from "./hindiScript.js";
import { isHesitation } from "./turnIntent.js";

export type EndpointWaits = {
  /** Waits after the last new word, by how finished the sentence sounds. */
  finishedMs: number;
  unsureMs: number;
  unfinishedMs: number;
  maxMs: number;
};
export const DEFAULT_WAITS: EndpointWaits = { finishedMs: 600, unsureMs: 1_200, unfinishedMs: 2_500, maxMs: 4_000 };

const FINISHED_PROBABILITY = 0.8;
const UNFINISHED_PROBABILITY = 0.4;
const PROMPT_AFTER_MS = 10_000;
const NO_ANSWER_AFTER_MS = 25_000;
const STUCK_AFTER_MS = 6_000;
// A pause long enough to start preparing a reply, which is still cancelled if the student goes on.
const PAUSE_MS = 100;
// Sound is heard in short bursts, so a gap this long means quiet.
const SOUND_GAP_MS = 400;
// Words usually arrive within this time of being spoken. Later ones are the service rereading the same audio.
const TRANSCRIPT_LAG_MS = 700;
// Without a transcript only quiet can end an answer, so allow for pauses between sentences.
const QUIET_MS = 1_500;
const MAX_BY_SOUND_MS = 45_000;

export type EndpointEvents = {
  /** The answer is over. New words can still reopen it until `close` is called. */
  onEnded(ending: Extract<AnswerEnding, "finished" | "unsure" | "unfinished" | "maximum" | "silence">, waitMs: number): void;
  onResumed(): void;
  /** The student paused and may be finished. */
  onPause(text: string): void;
  /** Nothing said for a while. */
  onPrompt(): void;
  onNoAnswer(): void;
  /** There is sound but no transcript. From now on quiet ends the answer, until words arrive after all. */
  onStuck(): void;
};

type Deps = {
  now(): Date;
  schedule(callback: () => void, delayMs: number): () => void;
  waits?: EndpointWaits;
  /** Extra time that has already been granted for this question. */
  extraMs?: number;
  /** What the student had already said before a control interrupted this answer. */
  spoken?: string;
  /** Set after the prompt has played once for this question. */
  prompted?: boolean;
};

const tokens = (text: string) => text.replace(/�/gu, "").normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu) ?? [];

/** Decide when a spoken answer is over. One controller per question; it does no I/O. */
export function createEndpoint(events: EndpointEvents, { now, schedule, waits = DEFAULT_WAITS, extraMs = 0, prompted = false, spoken = "" }: Deps) {
  const ms = () => now().getTime();
  const startedAt = ms();
  let text = spoken;
  let words = tokens(spoken).length;
  let lastWord = tokens(spoken).at(-1) ?? "";
  let probability: number | null = null;
  let lastWordAt: number | undefined;
  let lastSoundAt: number | undefined;
  let soundSince: number | undefined;
  let lastPartialAt = startedAt;
  let phase: "waiting" | "speaking" | "ended" | "closed" = "waiting";
  let bySound: { since: number; untilWords: boolean } | undefined;
  let cancelTimer: (() => void) | undefined;
  let cancelPause: (() => void) | undefined;

  function wait(): { ending: "finished" | "unsure" | "unfinished"; waitMs: number } {
    if (endsUnfinished(text) || (probability !== null && probability < UNFINISHED_PROBABILITY)) return { ending: "unfinished", waitMs: waits.unfinishedMs };
    if (probability !== null && probability >= FINISHED_PROBABILITY) return { ending: "finished", waitMs: waits.finishedMs };
    return { ending: "unsure", waitMs: waits.unsureMs };
  }

  function arm() {
    cancelTimer?.();
    cancelTimer = undefined;
    if (phase === "waiting") {
      const due = startedAt + extraMs + (prompted ? NO_ANSWER_AFTER_MS : PROMPT_AFTER_MS);
      cancelTimer = schedule(() => {
        if (phase !== "waiting") return;
        if (prompted) {
          phase = "closed";
          events.onNoAnswer();
        } else {
          prompted = true;
          arm();
          events.onPrompt();
        }
      }, Math.max(0, due - ms()));
    } else if (phase === "speaking" && bySound) {
      cancelTimer = schedule(checkQuiet, Math.max(0, Math.min(lastSoundAt! + QUIET_MS, bySound.since + MAX_BY_SOUND_MS) - ms()));
    } else if (phase === "speaking") {
      cancelTimer = schedule(check, Math.max(0, lastWordAt! + wait().waitMs - ms()));
    }
  }

  function check() {
    if (phase !== "speaking") return;
    const { ending, waitMs } = wait();
    const maxAt = lastWordAt! + waits.maxMs;
    const at = ms();
    if (at >= maxAt) return end("maximum", at - lastWordAt!);
    // Someone who is still making a sound gets longer, unless the sentence already sounds finished.
    if (ending !== "finished" && lastSoundAt !== undefined && at - lastSoundAt < SOUND_GAP_MS) {
      cancelTimer = schedule(check, Math.min(lastSoundAt + SOUND_GAP_MS, maxAt) - at);
      return;
    }
    end(ending, waitMs);
  }

  function checkQuiet() {
    if (phase !== "speaking" || !bySound) return;
    if (ms() - lastSoundAt! >= QUIET_MS) end("silence", QUIET_MS);
    else if (ms() - bySound.since >= MAX_BY_SOUND_MS) end("maximum", 0);
    else arm();
  }

  function end(ending: Parameters<EndpointEvents["onEnded"]>[0], waitMs: number) {
    cancelPause?.();
    phase = "ended";
    events.onEnded(ending, waitMs);
  }

  function armPause(delayMs = PAUSE_MS) {
    cancelPause?.();
    cancelPause = schedule(() => {
      if (phase !== "speaking" || bySound || endsUnfinished(text)) return;
      const quietFor = lastSoundAt === undefined ? SOUND_GAP_MS : ms() - lastSoundAt;
      if (quietFor < SOUND_GAP_MS) armPause(SOUND_GAP_MS - quietFor);
      else events.onPause(text);
    }, delayMs);
  }

  function close() {
    phase = "closed";
    cancelTimer?.();
    cancelPause?.();
  }

  arm();
  return {
    /** The whole answer so far, with the service's own estimate that the speaker is done. */
    partial(next: string, turnProbability: number | null) {
      if (phase === "closed") return;
      lastPartialAt = ms();
      if (isHesitation(next)) return;
      const found = tokens(next);
      const grew = found.length > words
        // The last word was still being written ("tomb" becoming "tombstone").
        || (found.length === words && found.at(-1) !== lastWord && found.at(-1)!.startsWith(lastWord));
      // While it rereads the audio, the service sends short versions of the same answer. They say nothing about the ending.
      if (!grew && found.length < words) return;
      if (bySound?.untilWords) bySound = undefined;
      text = next.replaceAll("\uFFFD", "").trim();
      lastWord = found.at(-1)!;
      words = Math.max(words, found.length);
      probability = turnProbability;
      if (grew) {
        const at = ms();
        const spokenAt = lastSoundAt === undefined ? at : Math.min(at, lastSoundAt + TRANSCRIPT_LAG_MS);
        const late = phase === "ended" && spokenAt < at;
        lastWordAt = Math.max(lastWordAt ?? spokenAt, spokenAt);
        // Text that trickles in after the student went quiet belongs to the answer but does not reopen it.
        if (late) return;
        const resumed = phase === "ended";
        phase = "speaking";
        arm();
        armPause();
        if (resumed) events.onResumed();
      } else if (phase === "speaking") arm();
    },
    /** Call for each stretch of audio that is louder than the room. */
    sound() {
      if (phase === "closed") return;
      const at = ms();
      if (lastSoundAt === undefined || at - lastSoundAt > 1_000) soundSince = at;
      lastSoundAt = at;
      if (!bySound && at - Math.max(soundSince!, lastPartialAt) >= STUCK_AFTER_MS) {
        bySound = { since: at, untilWords: true };
        events.onStuck();
      }
      if (bySound && phase === "waiting") {
        phase = "speaking";
        arm();
      }
    },
    /** Transcription has failed for this answer, so listen for quiet instead. */
    listenBySound() {
      if (phase === "ended" || phase === "closed") return;
      bySound = { since: ms(), untilWords: false };
      cancelPause?.();
      if (lastSoundAt !== undefined) phase = "speaking";
      arm();
    },
    /** True while the transcript cannot be trusted to hold the whole answer. */
    bySound: () => bySound !== undefined,
    /** The longest version of the answer so far. */
    text: () => text,
    close,
  };
}

export type Endpoint = ReturnType<typeof createEndpoint>;

const MIN_SPEECH_LEVEL = 0.006;
const FLOOR_WINDOW = 150;
// Someone who talks from the first frame must not be taken for the room.
const MAX_FLOOR = 0.02;

/** Tells speech from the room. Every room and laptop differs, so it compares each frame with the quietest recent ones. */
export function createSoundDetector() {
  const recent: number[] = [];
  return (frame: Buffer): boolean => {
    let energy = 0;
    for (let offset = 0; offset + 1 < frame.length; offset += 2) {
      const sample = frame.readInt16LE(offset) / 32_768;
      energy += sample * sample;
    }
    const level = Math.sqrt(energy / Math.max(1, frame.length >> 1));
    recent.push(level);
    if (recent.length > FLOOR_WINDOW) recent.shift();
    const floor = Math.min(MAX_FLOOR, [...recent].sort((a, b) => a - b)[Math.floor(recent.length / 10)]);
    return level > Math.max(MIN_SPEECH_LEVEL, floor * 2.5);
  };
}
