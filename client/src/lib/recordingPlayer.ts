import { recordingTimeline, type RecordingPiece } from "./recordingModel.ts";

export const playbackSpeeds = [1, 1.25, 1.5, 2];
// Moving the slider passes many pieces. Only the one it rests on is fetched.
const SETTLE_MS = 150;

export type PlayerState = {
  status: "paused" | "loading" | "playing" | "failed";
  positionMs: number;
  /** The transcript line that is being heard. */
  sequence: number | null;
  speed: number;
};

type Deps = {
  pieces: readonly RecordingPiece[];
  /** Gives an address the audio element can play. */
  load(pieceId: string): Promise<string>;
  release(address: string): void;
  makeAudio(): HTMLAudioElement;
  wait(ms: number): Promise<void>;
};

/** Plays the stored pieces as one recording, or only those of one transcript line. */
export function createRecordingPlayer({ pieces, load, release, makeAudio, wait }: Deps) {
  const timeline = recordingTimeline(pieces);
  const addresses = new Map<string, Promise<string>>();
  const listeners = new Set<() => void>();
  let state: PlayerState = { status: "paused", positionMs: 0, sequence: null, speed: 1 };
  let audio: HTMLAudioElement | undefined;
  let index = 0;
  /** Set while only one transcript line is played. */
  let line: number | null = null;
  /** A newer action makes the results of an older one worthless. */
  let run = 0;

  function set(change: Partial<PlayerState>) {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  }

  function addressOf(id: string) {
    const known = addresses.get(id);
    if (known) return known;
    const address = load(id);
    addresses.set(id, address);
    address.catch(() => { if (addresses.get(id) === address) addresses.delete(id); });
    return address;
  }

  function element() {
    if (audio) return audio;
    const made = makeAudio();
    made.ontimeupdate = () => {
      if (state.status === "playing") set({ positionMs: timeline.startOf(index) + Math.min(made.currentTime * 1_000, pieces[index].durationMs) });
    };
    made.onended = () => { if (state.status === "playing") finishPiece(); };
    made.onerror = () => { if (state.status === "playing") fail(); };
    audio = made;
    return made;
  }

  function fail() {
    run++;
    audio?.pause();
    set({ status: "failed" });
  }

  function stop(positionMs = state.positionMs) {
    run++;
    audio?.pause();
    set({ status: "paused", positionMs, sequence: null });
  }

  function finishPiece() {
    const next = timeline.nextIndex(index, line);
    if (next !== null) return void start(next, 0);
    const end = timeline.startOf(index) + pieces[index].durationMs;
    line = null;
    stop(end);
  }

  async function start(at: number, offsetMs: number, settleMs = 0) {
    const mine = ++run;
    const player = element();
    player.pause();
    index = at;
    set({ status: "loading", positionMs: timeline.startOf(at) + offsetMs, sequence: pieces[at].sequence });
    try {
      if (settleMs) await wait(settleMs);
      if (mine !== run) return;
      const address = await addressOf(pieces[at].id);
      if (mine !== run) return;
      if (player.src !== address) player.src = address;
      player.currentTime = offsetMs / 1_000;
      player.defaultPlaybackRate = player.playbackRate = state.speed;
      await player.play();
      if (mine !== run) return;
      set({ status: "playing" });
    } catch (error) {
      if (mine !== run) return;
      // The browser wants another click before it plays. The piece is ready by then.
      if (error instanceof Error && error.name === "NotAllowedError") stop();
      else fail();
      return;
    }
    const next = timeline.nextIndex(at, line);
    if (next !== null) void addressOf(pieces[next].id).catch(() => undefined);
  }

  function playFrom(positionMs: number, settleMs?: number) {
    const place = timeline.placeAt(positionMs) ?? { index: 0, offsetMs: 0 };
    void start(place.index, place.offsetMs, settleMs);
  }

  const busy = () => state.status === "playing" || state.status === "loading";

  return {
    totalMs: timeline.totalMs,
    lines: timeline.lines,
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    toggle() {
      if (busy()) stop();
      else playFrom(state.positionMs);
    },
    /** Plays one transcript line, or stops it when it is the one being heard. */
    toggleLine(sequence: number) {
      if (busy() && state.sequence === sequence) return stop();
      const first = timeline.nextIndex(-1, sequence);
      if (first === null) return;
      line = sequence;
      void start(first, 0);
    },
    seek(positionMs: number) {
      const target = Math.max(0, Math.min(timeline.totalMs, positionMs));
      line = null;
      if (busy() && target < timeline.totalMs) playFrom(target, SETTLE_MS);
      else stop(target);
    },
    setSpeed(speed: number) {
      if (audio) audio.defaultPlaybackRate = audio.playbackRate = speed;
      set({ speed });
    },
    /** Stops and frees the sound. The player can be used again after it. */
    dispose() {
      stop();
      for (const address of addresses.values()) void address.then(release, () => undefined);
      addresses.clear();
      if (audio) audio.onerror = audio.onended = audio.ontimeupdate = null;
      audio = undefined;
    },
  };
}

export type RecordingPlayer = ReturnType<typeof createRecordingPlayer>;
