const MP3 = "audio/mpeg";
const MAX_ITEM_BYTES = 5 * 1024 * 1024;

type AudioItem = {
  id: string;
  chunks: ArrayBuffer[];
  bytes: number;
  ended: boolean;
};

type Playback = {
  item: AudioItem;
  started?: boolean;
  dispose?: () => void;
  pump?: () => void;
};

/** The examiner may be played a little slower. Anything else is a mistake, so it plays at normal speed. */
export const playbackSpeed = (rate: unknown) => typeof rate === "number" && rate >= 0.8 && rate <= 1 ? rate : 1;

type PlaybackOptions = {
  context: AudioContext;
  onStarted(audioId: string, startedAt: number): void;
  onPlayed(audioId: string): void;
  onPendingChange(pending: boolean): void;
  onPlayingChange(playing: boolean): void;
  onError(): void;
};

export function createMp3Playback({ context, onStarted, onPlayed, onPendingChange, onPlayingChange, onError }: PlaybackOptions) {
  const queue: AudioItem[] = [];
  let receiving: AudioItem | undefined;
  let active: Playback | undefined;
  let speed = 1;

  function stopAll() {
    const previous = active;
    active = undefined;
    receiving = undefined;
    queue.length = 0;
    previous?.dispose?.();
    onPlayingChange(false);
    onPendingChange(false);
  }

  function fail() {
    stopAll();
    onError();
  }

  function complete(run: Playback) {
    if (active !== run) return;
    active = undefined;
    queue.shift();
    run.dispose?.();
    onPlayingChange(false);
    onPlayed(run.item.id);
    if (queue.length) playNext();
    else onPendingChange(false);
  }

  function started(run: Playback, at: number) {
    if (active !== run) return;
    if (!run.started) {
      run.started = true;
      onStarted(run.item.id, at);
    }
    if (active === run) onPlayingChange(true);
  }

  // Slowing this kind of source down would also make the voice deeper, so it always plays at normal speed.
  function bufferItem(run: Playback) {
    const { item } = run;
    run.pump = () => {
      if (active !== run || !item.ended) return;
      run.pump = undefined;
      const bytes = new Uint8Array(item.bytes);
      let offset = 0;
      for (const chunk of item.chunks) {
        bytes.set(new Uint8Array(chunk), offset);
        offset += chunk.byteLength;
      }
      item.chunks.length = 0;

      void context.decodeAudioData(bytes.buffer).then(buffer => {
        if (active !== run) return;
        const source = context.createBufferSource();
        let scheduled = false;
        let onsetTimer: ReturnType<typeof setTimeout> | undefined;
        run.dispose = () => {
          clearTimeout(onsetTimer);
          source.onended = null;
          if (scheduled) source.stop();
          source.disconnect();
        };
        source.buffer = buffer;
        source.connect(context.destination);
        const startTime = context.currentTime;
        const scheduledAt = performance.now();
        // The render clock can stay still after start(), for example in a suspended context.
        function reportOnset() {
          clearTimeout(onsetTimer);
          if (active !== run || run.started) return;
          const renderedSec = context.currentTime - startTime;
          if (renderedSec > 0) started(run, Math.max(scheduledAt, performance.now() - renderedSec * 1_000));
          else onsetTimer = setTimeout(reportOnset, 10);
        }
        source.onended = () => {
          reportOnset();
          complete(run);
        };
        source.start(startTime);
        scheduled = true;
        reportOnset();
      }).catch(() => { if (active === run) fail(); });
    };
    run.pump();
  }

  function streamItem(run: Playback) {
    const { item } = run;
    const mediaSource = new MediaSource();
    const player = new Audio();
    const objectUrl = URL.createObjectURL(mediaSource);
    let source: SourceBuffer | undefined;
    let chunkIndex = 0;
    let sealed = false;

    function fallback() {
      if (active !== run) return;
      if (run.started) return fail();
      run.dispose?.();
      run.dispose = undefined;
      bufferItem(run);
    }

    function pump() {
      if (active !== run || sealed || !source || source.updating) return;
      try {
        const chunk = item.chunks[chunkIndex];
        if (chunk) {
          source.appendBuffer(chunk);
          chunkIndex++;
        } else if (item.ended) {
          mediaSource.endOfStream();
          sealed = true;
        }
      } catch { fallback(); }
    }

    run.dispose = () => {
      mediaSource.onsourceopen = null;
      if (source) source.onupdateend = source.onerror = null;
      player.onended = player.onerror = player.onplaying = player.onwaiting = null;
      player.pause();
      player.removeAttribute("src");
      player.load();
      URL.revokeObjectURL(objectUrl);
    };
    run.pump = pump;
    mediaSource.onsourceopen = () => {
      if (active !== run) return;
      try {
        source = mediaSource.addSourceBuffer(MP3);
        source.mode = "sequence";
        source.onupdateend = pump;
        source.onerror = fallback;
        pump();
      } catch { fallback(); }
    };
    player.onplaying = event => { if (run.pump === pump) started(run, event.timeStamp); };
    player.onwaiting = () => { if (active === run && run.pump === pump) onPlayingChange(false); };
    player.onended = () => { if (sealed) complete(run); };
    player.onerror = fallback;
    player.src = objectUrl;
    // Loading a source resets the speed to the default one, so set both.
    player.preservesPitch = true;
    player.defaultPlaybackRate = player.playbackRate = speed;
    void player.play().catch(() => { if (run.pump === pump) fallback(); });
  }

  function playNext() {
    const item = queue[0];
    if (active || !item?.bytes) return;
    const run: Playback = { item };
    active = run;
    if (typeof MediaSource !== "undefined" && MediaSource.isTypeSupported(MP3)) {
      try {
        streamItem(run);
        return;
      } catch {
        run.dispose?.();
        run.dispose = undefined;
      }
    }
    bufferItem(run);
  }

  return {
    setSpeed(rate: unknown) { speed = playbackSpeed(rate); },
    start(audioId: string) {
      if (receiving) return fail();
      receiving = { id: audioId, chunks: [], bytes: 0, ended: false };
      queue.push(receiving);
      onPendingChange(true);
    },
    append(bytes: ArrayBuffer) {
      if (!receiving || !bytes.byteLength || receiving.bytes + bytes.byteLength > MAX_ITEM_BYTES) return fail();
      const item = receiving;
      item.chunks.push(bytes);
      item.bytes += bytes.byteLength;
      if (active?.item === item) active.pump?.();
      else playNext();
    },
    end(audioId: string) {
      if (!receiving || receiving.id !== audioId || !receiving.bytes) return fail();
      const item = receiving;
      receiving = undefined;
      item.ended = true;
      if (active?.item === item) active.pump?.();
    },
    interruptIncomplete() {
      if (receiving) stopAll();
    },
    stopAll,
  };
}
