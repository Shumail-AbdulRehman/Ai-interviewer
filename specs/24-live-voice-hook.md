# Spec 24 — Live voice hook (client)

**Status:** Done
**Depends on:** Spec 07
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/src/hooks/useVivaVoice.ts`, `client/src/lib/vivaSessionReducer.ts`, `client/src/lib/mp3Playback.ts`, `client/tests/vivaSessionReducer.test.ts`, `specs/inventory/24-live-voice-hook.md`
**Reuses:** `ARCHITECTURE.md#live-socket-protocol`, `client/src/api/viva.api.ts`, `INVENTORY.md#assignment-voice`, `INVENTORY.md#turn-gate`, `INVENTORY.md#api-base-url`, `client/public/mic-processor.js`

## Goal

One hook gives the live page everything it needs: join, microphone streaming, examiner audio playback with played
acknowledgements, captions, question text, state, topic progress, reconnect, "Done answering" and "Leave".

## Scope

- `vivaSessionReducer.ts` (pure): state machine over socket events and local actions: `connecting → examiner →
  listening → thinking → examiner …`, `reconnecting`, `ended(reason)`, `error(code)`. Holds question text (growing),
  caption (partial/final), topicIndex/topicCount, elapsed seconds, mic level bucket. Derived flags: `canAnswerDone`
  (listening and caption has words), `showYourTurn`.
- `mp3Playback.ts`: plays MP3 items in order from binary frames between `audio.start` and `audio.end` using Media Source
  Extensions where supported (`audio/mpeg`), else buffers the whole item and decodes with `AudioContext`. Calls
  `onPlayed(audioId)` when an item finishes; exposes `stopAll()`.
- `useVivaVoice({assignmentId})`: calls `join` → opens `/ws/interview` with `hello`; mic capture via the existing
  AudioWorklet (`mic-processor.js`) as PCM16 at the reported sample rate; mic is muted while the examiner speaks (no
  barge-in in v1); sends `speech.start` from the existing turn gate; sends `audio.played`; `answerDone()`, `leave()`;
  auto-reconnect with a new RESUME ticket (`join` again) up to 2 minutes, then `ended`; heartbeat `ping` every 15 s.
  Cleans up mic, audio and socket on unmount.

## Explicit non-scope

- Page UI, orb, setup check screen → spec 31. Server protocol → spec 22.

## Reuse first

- Mic capture, noise gate and worklet loading from `useAssignmentInterviewVoice.ts`: extract the reusable parts into
  this hook's files rather than duplicating; the old hook is deleted in spec 32. `interviewTurnGate.ts` as is.

## Steps

1. Reducer + tests (every event × state). 2. Playback helper. 3. Hook. 4. Manual check against a local fake server
   script is optional; e2e coverage is spec 33.

## Done when

- [x] `node --experimental-strip-types --test tests/vivaSessionReducer.test.ts` passes: `question` chunks append text;
      `state listening` sets `showYourTurn`; `canAnswerDone` is false with an empty caption; socket close in listening
      → `reconnecting`; `ready {resumed:true}` restores topic progress; `ended {reason:"time"}` is terminal and ignores
      later events; no event can produce a correctness value in state. [unit]
- [x] `npm test` (client) passes with 0 failures; count in the Log. [unit]
- [x] `specs/inventory/24-live-voice-hook.md` lists the hook API and helpers. [static]
- [x] `npx tsc -b` and `npm run lint` pass with 0 errors and no new warnings. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Added the Viva voice hook, pure reducer, and ordered MP3 player. `start()` runs from the Start
  interview gesture so the browser can activate audio before the first join. The hook uses the spec 07 join API
  for each connection, acknowledges each clip after playback, pings every 15 seconds, and releases its audio,
  microphone, timers, and socket on unmount. `answerDone()` and `leave()` send the Viva protocol actions.
  - The inventory's `interviewTurnGate.ts` consumes the legacy WebRTC response lifecycle. Viva uses its own
    listening and playback state and carries over the assignment hook's worklet graph, three-frame speech onset,
    15-frame pre-roll, and backpressure guard. It uses the existing 0.008 default RMS threshold because microphone
    calibration and device setup belong to spec 31. The assignment hook remains available to its original caller
    until spec 32.
  - Spec 22 sends cumulative question snapshots and can replace the text on the final frame. The reducer accepts
    partial deltas as well and treats final text as authoritative. The server supplies topic progress on `ready`
    at join or resume. The hook converts the wire index to the zero-based index expected by spec 31 and keeps
    that progress until the next `ready`. A per-topic update would need a server protocol change.
  - Retries use fresh tickets for the same attempt for up to two minutes. The current join API can end that window
    early if the slot closes or resume expires. The client uses end reason `failed` for unconfirmed reconnect
    expiry and `completed` when an attempted resume returns `ALREADY_DONE` without the original end reason.
  - All 12 focused tests and 40 client unit tests passed with zero failures and zero skips. Client typecheck, the
    standalone test-file typecheck, and build passed. Lint found 0 errors and 27 unchanged warnings.
    Playback was verified with browser API fakes. The optional local browser run was omitted. Page integration
    and browser end-to-end coverage belong to specs 31 and 33. This spec has no tagged checks to defer.
  - GitHub issue and PR steps were skipped because the repository has no remote.
