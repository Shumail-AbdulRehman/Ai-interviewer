export const PING_MS = 5_000;
/** A ping without any answer for this long means that the connection is lost. */
export const SILENCE_MS = 15_000;

type WatchDeps = {
  ping(id: number): void;
  onLost(): void;
  now(): number;
  every(callback: () => void, ms: number): () => void;
};

/** Notices a connection that went silent without closing, for example when the Wi-Fi is on but has no internet. */
export function createConnectionWatch({ ping, onLost, now, every }: WatchDeps) {
  let id = 0;
  /** When the oldest ping without an answer was sent. Background tabs run timers late, so time alone proves nothing. */
  let waitingSince: number | undefined;
  let cancel: (() => void) | undefined;

  function check() {
    if (waitingSince !== undefined && now() - waitingSince >= SILENCE_MS) return onLost();
    waitingSince ??= now();
    ping(++id);
  }
  return {
    start() {
      if (cancel) return;
      cancel = every(check, PING_MS);
      check();
    },
    /** Any message from the server shows that the connection works. */
    heard() { waitingSince = undefined; },
    /** The best guess of when the connection broke. */
    lostSince: () => waitingSince ?? now(),
    stop() {
      cancel?.();
      cancel = waitingSince = undefined;
    },
  };
}
