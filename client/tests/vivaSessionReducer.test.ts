import assert from "node:assert/strict";
import { test } from "node:test";
import { createMp3Playback } from "../src/lib/mp3Playback.ts";
import {
  createVivaControls, initialVivaSession, parseVivaFrame,
  vivaSessionFlags, vivaSessionReducer,
} from "../src/lib/vivaSessionReducer.ts";
import type { VivaSessionEvent, VivaSessionState } from "../src/lib/vivaSessionReducer.ts";

const reduce = (...events: VivaSessionEvent[]) => events.reduce(vivaSessionReducer, initialVivaSession);
const ready = { type: "ready", resumed: false, elapsedSec: 0, topicIndex: 1, topicCount: 5 } as const;
const progress = { type: "topic.progress", topicIndex: 2 } as const;
const listening = { type: "state", value: "listening" } as const;
const audioStart = { type: "audio.start", audioId: "a", kind: "stream" } as const;
const thinking = { type: "state", value: "thinking" } as const;
const closed = { type: "socket.closed" } as const;
const caption = { type: "caption", text: "Linear probing", final: false } as const;
const ended = { type: "ended", reason: "time" } as const;
const error = { type: "error", code: "INTERVIEW_ERROR", message: "The connection failed.", retryable: false } as const;
const question = (text: string, final = false, id = "question-2") => ({ type: "question", id, text, final }) as const;

test("question chunks append and cumulative snapshots do not repeat earlier words", () => {
  const draft = reduce(ready, question("Why"), question(" does"), question("Why does probing"));
  assert.equal(draft.question, "Why does probing");
  assert.equal(draft.questionFinal, false);

  const final = vivaSessionReducer(draft, question("Why does probing stop?", true));
  assert.equal(final.question, "Why does probing stop?");
  assert.equal(final.questionFinal, true);
  assert.equal(vivaSessionReducer(final, question(" stale text")), final);
});

test("final question frames can replace drafts and a new question clears the old caption", () => {
  const state = reduce(ready, question("Why does"), listening, caption, thinking, question("Could you explain?", true));
  assert.equal(state.question, "Could you explain?");
  assert.equal(state.caption, caption.text);

  const next = vivaSessionReducer(state, question("What is a hash?", true, "question-4"));
  assert.equal(next.question, "What is a hash?");
  assert.equal(next.caption, "");
  assert.equal(next.captionFinal, false);
});

test("queued examiner audio suppresses the listening controls and microphone level until playback finishes", () => {
  const state = reduce(ready, listening, caption, { type: "mic.level", level: 3 }, { type: "audio.pending", value: true });
  assert.equal(state.micLevel, 0);
  assert.deepEqual(vivaSessionFlags(state), {
    showYourTurn: false, micOpen: false, canRequestRepeat: false, canRequestTime: false, actionCaption: null,
  });
  assert.equal(vivaSessionReducer(state, { type: "mic.level", level: 1 }), state);

  const playable = vivaSessionReducer(state, { type: "audio.playing", value: true });
  assert.equal(playable.isPlaying, true);
  const done = vivaSessionReducer(playable, { type: "audio.playing", value: false });
  assert.equal(vivaSessionReducer(done, { type: "audio.pending", value: false }).audioPending, false);
});

test("server actions provide neutral captions and can change or clear without a phase change", () => {
  const examiner = { type: "state", value: "examiner", action: "repeat" } as const;
  const parsed = parseVivaFrame(JSON.stringify(examiner));
  assert.deepEqual(parsed, examiner);
  assert(parsed);
  const state = reduce(ready, caption, parsed);
  assert.equal(state.action, "repeat");
  assert.equal(vivaSessionFlags(state).actionCaption, "Repeating the question");
  assert.equal(state.caption, caption.text);

  const waiting = vivaSessionReducer(state, { ...listening, action: "grant_time" });
  assert.equal(vivaSessionFlags(waiting).actionCaption, "Extra time added. Take your time.");
  assert.equal(vivaSessionFlags(waiting).canRequestRepeat, true);
  assert.equal(vivaSessionReducer(waiting, { ...listening, action: "grant_time" }), waiting);
  assert.equal(vivaSessionReducer(waiting, listening).action, null);
  for (const event of [ready, closed, ended, error, { type: "leave" }] as const) {
    assert.equal(vivaSessionReducer(waiting, event).action, null);
  }
  assert.deepEqual(parseVivaFrame('{"type":"state","value":"listening","action":"unknown"}'), listening);
  assert.deepEqual(parseVivaFrame('{"type":"state","value":"listening","action":"__proto__"}'), listening);
});

test("repeat and time send one fieldless message per accepted press and share a debounce", () => {
  let now = 0;
  const sent: unknown[] = [];
  const controls = createVivaControls(frame => { sent.push(frame); return true; }, () => now);
  const state = reduce(ready, listening);
  assert.equal(controls("control.repeat", state), true);
  assert.equal(controls("control.repeat", state), false);
  assert.equal(controls("control.need_time", state), false);
  now = 1_000;
  assert.equal(controls("control.need_time", state), true);
  assert.equal(controls("control.need_time", state), false);
  assert.deepEqual(sent, [{ type: "control.repeat" }, { type: "control.need_time" }]);
});

test("both control requests are blocked during examiner audio and unavailable phases", () => {
  let sent = 0;
  const controls = createVivaControls(() => { sent++; return true; }, () => 0);
  for (const state of [
    initialVivaSession, reduce(ready), reduce(ready, listening, audioStart),
    reduce(ready, listening, { type: "audio.playing", value: true }),
    reduce(ready, listening, thinking), reduce(ready, listening, closed),
    reduce(ready, listening, ended), reduce(ready, listening, { type: "leave" }),
  ]) {
    assert.equal(vivaSessionFlags(state).canRequestRepeat, false);
    assert.equal(vivaSessionFlags(state).canRequestTime, false);
    assert.equal(controls("control.repeat", state), false);
    assert.equal(controls("control.need_time", state), false);
  }
  assert.equal(sent, 0);
});

test("a failed control send leaves the next press eligible", () => {
  let sent = false;
  const controls = createVivaControls(() => sent, () => 0);
  const state = reduce(ready, listening);
  assert.equal(controls("control.repeat", state), false);
  sent = true;
  assert.equal(controls("control.repeat", state), true);
});

test("topic progress updates only the zero-based index on the active connection", () => {
  const state = reduce(ready, question("Previous question", true), { ...caption, final: true }, thinking,
    { type: "audio.pending", value: true }, { type: "audio.playing", value: true });
  const parsed = parseVivaFrame(JSON.stringify({ ...progress, verdict: "wrong" }));
  assert.deepEqual(parsed, progress);
  assert(parsed);
  assert.deepEqual(vivaSessionReducer(state, parsed), { ...state, topicIndex: 1 });
  assert.deepEqual(vivaSessionReducer(state, { ...progress, topicIndex: 5 }), { ...state, topicIndex: 4 });
});

test("topic progress rejects invalid indices and ignores positions beyond the ready count", () => {
  for (const topicIndex of [undefined, null, "2", 0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(parseVivaFrame(JSON.stringify({ ...progress, topicIndex })), null);
  }
  const state = reduce(ready);
  const outside = parseVivaFrame(JSON.stringify({ ...progress, topicIndex: 6 }));
  assert(outside);
  assert.equal(vivaSessionReducer(state, outside), state);
  assert.equal(vivaSessionReducer(initialVivaSession, progress), initialVivaSession);
});

test("more time moves the closing cue and leaves the topic alone", () => {
  const closingNotice = { startSec: 840, softCloseSec: 900 };
  const before = reduce({ ...ready, closingNotice: { startSec: 270, softCloseSec: 330 } }, progress);
  const longer = parseVivaFrame(JSON.stringify({ ...progress, closingNotice }));
  assert(longer);
  assert.deepEqual(vivaSessionReducer(before, longer), { ...before, closingNotice });
  assert.deepEqual(vivaSessionReducer(before, progress), before);
  for (const broken of [null, "late", { startSec: 900, softCloseSec: 840 }, { startSec: 1 }]) {
    assert.deepEqual(parseVivaFrame(JSON.stringify({ ...progress, closingNotice: broken })), progress);
  }
});

test("ready may say how fast to play", () => {
  assert.deepEqual(parseVivaFrame(JSON.stringify({ ...ready, speechRate: 0.9 })), { ...ready, speechRate: 0.9 });
  assert.deepEqual(parseVivaFrame(JSON.stringify({ ...ready, speechRate: "fast" })), ready);
});

test("closing the socket while listening reconnects and resumed ready restores topic progress", () => {
  const disconnected = reduce(ready, question("Previous question", true), listening, caption, { type: "mic.level", level: 3 }, closed);
  assert.equal(disconnected.phase, "reconnecting");
  assert.equal(disconnected.micLevel, 0);
  assert.equal(vivaSessionFlags(disconnected).micOpen, false);

  const resumed = vivaSessionReducer(disconnected, { ...ready, resumed: true, elapsedSec: 123, topicIndex: 3 });
  assert.equal(resumed.phase, "examiner");
  assert.equal(resumed.resumed, true);
  assert.equal(resumed.elapsedSec, 123);
  assert.equal(resumed.topicIndex, 2);
  assert.equal(resumed.topicCount, 5);
  assert.equal(resumed.caption, "");
  assert.equal(resumed.question, "");
  assert.equal(vivaSessionReducer(resumed, { type: "clock", elapsedSec: 124 }).elapsedSec, 124);
});

test("retryable errors reconnect, terminal errors survive a socket close, and the server can still confirm the end", () => {
  const recovering = reduce(ready, listening, { ...error, retryable: true });
  assert.equal(recovering.phase, "reconnecting");
  assert.equal(recovering.error?.code, error.code);
  assert.equal(vivaSessionReducer(recovering, { ...ready, resumed: true }).error, null);

  const failed = reduce(ready, listening, error, closed);
  assert.equal(failed.phase, "error");
  assert.equal(failed.error?.code, error.code);
  assert.equal(vivaSessionReducer(failed, { type: "ended", reason: "failed" }).endReason, "failed");
  assert.equal(vivaSessionReducer(failed, { type: "ended", reason: "failed" }).error?.code, error.code);
  assert.equal(vivaSessionReducer(failed, { type: "ended", reason: "time" }).error, null);
  assert.equal(reduce(ready, { type: "leave" }).phase, "closing");
  assert.equal(reduce(ready, { type: "state", value: "ended" }, ended).endReason, "time");
});

const events: VivaSessionEvent[] = [
  ready, progress, listening, thinking, { type: "state", value: "closing" }, { type: "state", value: "examiner" },
  { type: "state", value: "reconnecting" }, { type: "state", value: "ended" }, question("Why?"), caption,
  { type: "audio.start", audioId: "a", kind: "stream" }, { type: "audio.end", audioId: "a" },
  ended, error, { ...error, retryable: true }, closed, { type: "mic.level", level: 2 },
  { type: "clock", elapsedSec: 40 }, { type: "audio.pending", value: true }, { type: "audio.playing", value: true },
  { type: "leave" },
];

test("time expiry is terminal and ignores every later event", () => {
  const state = reduce(ready, listening, caption, ended);
  assert.equal(state.phase, "ended");
  assert.equal(state.endReason, "time");
  for (const event of events) assert.equal(vivaSessionReducer(state, event), state, event.type);
});

test("the reducer assigns only published session fields across events and phases", () => {
  const phases = [initialVivaSession, ...events.map(event => reduce(ready, event))];
  const publicKeys = Object.keys(initialVivaSession).sort();
  for (const state of phases) {
    for (const event of events) {
      const extra = { ...event, correct: true, verdict: "wrong", score: 0 };
      const next: VivaSessionState = vivaSessionReducer(state, extra);
      assert.deepEqual(Object.keys(next).sort(), publicKeys);
      assert.deepEqual(next, vivaSessionReducer(state, event));
    }
  }
  assert.deepEqual(parseVivaFrame(JSON.stringify({ ...caption, correct: true })), caption);
  assert.equal(parseVivaFrame('{"type":"state","value":"correct"}'), null);
  assert.equal(parseVivaFrame('{"type":"verdict","value":"wrong"}'), null);
  assert.equal(parseVivaFrame('{"type":"ready","topicIndex":-1}'), null);
  assert.equal(parseVivaFrame('{"type":'), null);
});

function decodedPlayback({ advanceOnStart = true } = {}) {
  const decoded: number[][] = [];
  const sources: Array<{ onended: (() => void) | null; stopped: boolean }> = [];
  const played: string[] = [];
  const started: { id: string; at: number }[] = [];
  const pending: boolean[] = [];
  const playing: boolean[] = [];
  let errors = 0;
  const context = {
    currentTime: 0,
    async decodeAudioData(bytes: ArrayBuffer) {
      decoded.push([...new Uint8Array(bytes)]);
      return {};
    },
    createBufferSource() {
      const source = {
        onended: null, stopped: false, connect() {}, disconnect() {},
        start: () => { if (advanceOnStart) context.currentTime += 0.003; },
        stop() { this.stopped = true; },
      };
      sources.push(source);
      return source;
    },
  };
  const player = createMp3Playback({
    context: context as unknown as AudioContext, onStarted: (id, at) => started.push({ id, at }),
    onPlayed: id => played.push(id), onPendingChange: value => pending.push(value),
    onPlayingChange: value => playing.push(value), onError: () => { errors++; },
  });
  return { player, context, decoded, sources, started, played, pending, playing, get errors() { return errors; } };
}

const bytes = (...values: number[]) => Uint8Array.from(values).buffer;

test("buffered MP3 playback waits for each item's end and acknowledges queued items in playback order", async () => {
  const { player, decoded, sources, started, played, pending, playing } = decodedPlayback();
  player.start("ack");
  player.append(bytes(1, 2));
  player.append(bytes(3));
  assert.deepEqual(decoded, []);
  assert.equal(started.length, 0);
  player.end("ack");
  player.start("question");
  player.append(bytes(4));
  player.end("question");
  await Promise.resolve();
  assert.deepEqual(decoded, [[1, 2, 3]]);
  assert.deepEqual(started.map(item => item.id), ["ack"]);
  assert(Number.isFinite(started[0].at));
  assert.deepEqual(played, []);
  assert.equal(playing.at(-1), true);
  sources[0].onended?.();
  await Promise.resolve();
  assert.deepEqual(decoded, [[1, 2, 3], [4]]);
  assert.deepEqual(started.map(item => item.id), ["ack", "question"]);
  assert.deepEqual(played, ["ack"]);
  sources[1].onended?.();
  assert.deepEqual(played, ["ack", "question"]);
  assert.equal(pending.at(-1), false);
  assert.equal(playing.at(-1), false);
});

test("stopping MP3 playback cancels active and decoding items and prevents stale acknowledgements", async () => {
  const { player, sources, started, played } = decodedPlayback();
  player.start("old");
  player.append(bytes(1));
  player.end("old");
  await Promise.resolve();
  const staleEnd = sources[0].onended;
  player.stopAll();
  assert.equal(sources[0].stopped, true);
  staleEnd?.();

  player.start("next");
  player.append(bytes(2));
  player.end("next");
  player.stopAll();
  await Promise.resolve();
  assert.equal(sources.length, 1);
  assert.deepEqual(started.map(item => item.id), ["old"]);
  assert.deepEqual(played, []);
});

test("a buffered clip cancelled before rendering reports neither onset nor completion", async () => {
  const { player, context, sources, started, played } = decodedPlayback({ advanceOnStart: false });
  player.start("unrendered");
  player.append(bytes(1));
  player.end("unrendered");
  await Promise.resolve();
  assert.equal(sources.length, 1);
  assert.deepEqual(started, []);
  const staleEnd = sources[0].onended;
  player.stopAll();
  context.currentTime += 1;
  staleEnd?.();
  assert.deepEqual(started, []);
  assert.deepEqual(played, []);
});

test("an interrupted stream stops without acknowledgement so the closing clip can play", async () => {
  const playback = decodedPlayback();
  playback.player.start("interrupted");
  playback.player.append(bytes(1));
  playback.player.interruptIncomplete();
  playback.player.start("closing");
  playback.player.append(bytes(2));
  playback.player.end("closing");
  await Promise.resolve();
  assert.deepEqual(playback.decoded, [[2]]);
  playback.sources[0].onended?.();
  assert.deepEqual(playback.played, ["closing"]);
  assert.equal(playback.errors, 0);
});

test("Media Source appends MP3 chunks before audio.end and acknowledges only after playback ends", async t => {
  class FakeSourceBuffer {
    mode = "segments";
    updating = false;
    onupdateend: (() => void) | null = null;
    onerror: (() => void) | null = null;
    chunks: ArrayBuffer[] = [];

    appendBuffer(chunk: ArrayBuffer) {
      assert.equal(this.updating, false);
      this.chunks.push(chunk);
      this.updating = true;
    }

    finishUpdate() {
      this.updating = false;
      this.onupdateend?.();
    }
  }

  const source = new FakeSourceBuffer();
  const media = {
    onsourceopen: null as (() => void) | null,
    addSourceBuffer(mime: string) { assert.equal(mime, "audio/mpeg"); return source; },
    endOfStream: t.mock.fn(),
  };
  const audio = {
    onplaying: null as ((event: Event) => void) | null, onended: null as (() => void) | null,
    onwaiting: null as (() => void) | null,
    play: t.mock.fn(async () => {}), pause: t.mock.fn(), removeAttribute: t.mock.fn(), load: t.mock.fn(),
  };
  const mediaSourceEntry = Object.getOwnPropertyDescriptor(globalThis, "MediaSource");
  const audioEntry = Object.getOwnPropertyDescriptor(globalThis, "Audio");
  Object.defineProperty(globalThis, "MediaSource", { configurable: true, value: class {
    static isTypeSupported(mime: string) { return mime === "audio/mpeg"; }
    constructor() { return media; }
  } });
  Object.defineProperty(globalThis, "Audio", { configurable: true, value: class { constructor() { return audio; } } });
  t.after(() => {
    if (mediaSourceEntry) Object.defineProperty(globalThis, "MediaSource", mediaSourceEntry);
    else Reflect.deleteProperty(globalThis, "MediaSource");
    if (audioEntry) Object.defineProperty(globalThis, "Audio", audioEntry);
    else Reflect.deleteProperty(globalThis, "Audio");
  });
  t.mock.method(URL, "createObjectURL", () => "blob:mp3");
  const revoke = t.mock.method(URL, "revokeObjectURL", () => {});

  const { player, started, played, decoded, playing } = decodedPlayback();
  player.start("streamed");
  const first = bytes(1);
  const second = bytes(2);
  player.append(first);
  assert.equal(audio.play.mock.callCount(), 1);
  media.onsourceopen?.();
  assert.deepEqual(source.chunks, [first]);
  assert.deepEqual(started, []);
  const onset = new Event("playing");
  audio.onplaying?.(onset);
  assert.equal(playing.at(-1), true);
  audio.onwaiting?.();
  assert.equal(playing.at(-1), false);
  const stalePlaying = audio.onplaying;
  audio.onplaying?.(new Event("playing"));
  assert.equal(playing.at(-1), true);
  assert.deepEqual(started, [{ id: "streamed", at: onset.timeStamp }]);

  player.append(second);
  assert.deepEqual(source.chunks, [first]);
  source.finishUpdate();
  assert.deepEqual(source.chunks, [first, second]);
  player.end("streamed");
  assert.equal(media.endOfStream.mock.callCount(), 0);
  source.finishUpdate();
  assert.equal(media.endOfStream.mock.callCount(), 1);
  assert.deepEqual(played, []);
  audio.onended?.();
  assert.deepEqual(played, ["streamed"]);
  assert.deepEqual(decoded, []);
  assert.equal(revoke.mock.callCount(), 1);

  player.start("cancelled");
  player.append(first);
  const cancelledPlaying = audio.onplaying;
  player.interruptIncomplete();
  cancelledPlaying?.(new Event("playing"));
  stalePlaying?.(new Event("playing"));
  assert.deepEqual(started, [{ id: "streamed", at: onset.timeStamp }]);
  assert.deepEqual(played, ["streamed"]);
});

test("ready tells how long a student may be away, and an old server that does not say so still works", () => {
  const offline = { returnWithinSec: 240, returnsLeft: 2 };
  assert.deepEqual(parseVivaFrame(JSON.stringify({ ...ready, offline })), { ...ready, offline });
  for (const broken of [undefined, null, 5, {}, { returnWithinSec: -1, returnsLeft: 2 }, { returnWithinSec: 5, returnsLeft: "2" }]) {
    assert.deepEqual(parseVivaFrame(JSON.stringify({ ...ready, offline: broken })), ready);
  }
  assert.deepEqual(parseVivaFrame('{"type":"pong","id":4}'), { type: "pong" });
  assert.equal(reduce(ready).offline, null);
});

test("the moment to be back by stays the same over several tries and goes away after the return", () => {
  const offline = { returnWithinSec: 240, returnsLeft: 2 };
  const lost = reduce({ ...ready, offline }, question("Why?", true), { type: "socket.closed", returnBy: 9_000 }, closed);
  assert.deepEqual([lost.phase, lost.returnBy, lost.offline, lost.question], ["reconnecting", 9_000, offline, "Why?"]);
  const back = vivaSessionReducer(lost, { ...ready, resumed: true, offline: { returnWithinSec: 100, returnsLeft: 1 } });
  assert.deepEqual([back.returnBy, back.offline?.returnsLeft, back.resumed], [null, 1, true]);
  const asked = vivaSessionReducer(back, question("Why?", true));
  assert.equal(asked.resumed, true);
  assert.equal(vivaSessionReducer(asked, question("What next?", true, "question-9")).resumed, false);
  assert.equal(vivaSessionReducer(lost, { type: "ended", reason: "disconnected" }).endReason, "disconnected");
});
