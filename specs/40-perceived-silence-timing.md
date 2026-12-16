# Spec 40 — Measure perceived silence at the browser

**Status:** Done
**Depends on:** 22, 24
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `docs/research/viva-perceived-silence.md`, `specs/inventory/40-perceived-silence-timing.md`
**Reuses:** `ARCHITECTURE.md#live-socket-protocol`, `docs/research/answer-judging-latency.md`, `server/scripts/latencySpike.ts`, `server/src/viva/live/session.ts`, `server/src/viva/audio/voiceOutput.ts`, `server/tests/vivaSession.test.ts`, `client/src/lib/mp3Playback.ts`, `client/src/hooks/useVivaVoice.ts`, `client/tests/vivaSessionReducer.test.ts`

## Goal

Measure elapsed time from the student's last speech to the start of the first examiner audio they hear.
The current turn log generally tracks the next question, and `audio.played` reaches the server after a clip ends.

## Scope

- Record playback onset for the earliest examiner audio after each answer, including a prepared acknowledgement.
  Keep playback completion and follow-up timing available for their current uses.
- Use comparable timestamps or a same-clock elapsed duration and define treatment of missing or cancelled playback.
- This spec may edit the cited session, voice output, socket protocol, playback and hook code, and their unit tests,
  including `server/src/websocket/viva.socket.ts`. Reuse the existing timing and percentile helpers where applicable.

## Explicit non-scope

- Interview policy stays with spec 10. Provider selection and latency targets stay with specs 00 and 01.

## Steps

1. Trace acknowledgement audio from enqueue through browser playback.
2. Add an onset timing signal independent of completion. Test both buffered and streamed playback paths with fakes.
3. Report sample count, timing basis, exclusions, p50 and p95 against the < 1.0 s and < 2.0 s targets.

## Done when

- [x] Unit tests distinguish acknowledgement onset, follow-up onset and audio completion, including cancellation
      and turns with no playback onset. [unit]
- [x] Both unit suites, typechecks and builds pass. Client lint passes. [static]
- [ ] The research report includes sufficient real interview measurements to evaluate both targets.
      [requires: ElevenLabs API key and voice ID, OpenAI API key, PostgreSQL test database, recorded Urdu/English audio]

## Log

- **2026-12-11** — Added `audio.started` for buffered and streamed MP3 playback. The browser measures from
  the last loud mic chunk to playback onset on its monotonic clock. The existing answer timing JSON and
  `viva_turn` log now store acknowledgement-aware `firstPlayback` and separate `responsePlayback` data.
  `audio.played` still acknowledges completion. An onset reported before cancellation stays available.
  - The existing microphone gate and browser playback APIs provide an estimate of the acoustic gap.
    Buffered playback uses confirmed rendering, and Media Source uses the first `playing` event.
    Turns without a measured onset or speech timestamp have no sample. Closing audio is associated with
    a committed turn that is still in progress when the hard deadline interrupts it.
  - Passed 27 focused server tests and 15 focused client tests, then all 297 server and 98 client unit
    tests with zero failures or skips. Both typechecks and builds passed. Client lint exited successfully
    with 17 existing warnings outside the changed files. The research report's aggregation passed a
    smoke check with four synthetic turn records. GitHub issue and PR steps were skipped because the
    repository has no remote.
  - Deferred: needs ElevenLabs API key and voice ID, OpenAI API key, PostgreSQL test database, recorded
    Urdu/English audio. The research report contains zero real interview samples, so p50 and p95 remain
    unmeasured.
