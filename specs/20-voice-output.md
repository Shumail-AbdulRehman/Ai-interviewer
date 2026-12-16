# Spec 20 — Voice output pipeline

**Status:** Done
**Depends on:** Spec 14
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/src/viva/audio/voiceOutput.ts`, `server/tests/vivaVoiceOutput.test.ts`, `specs/inventory/20-voice-output.md`
**Reuses:** `server/src/viva/audio/ttsProvider.ts`, `server/src/viva/audio/preparedAudio.ts`, `server/src/viva/audio/phrases.ts`, `ARCHITECTURE.md#live-socket-protocol`

## Goal

One object per live session that plays the examiner's voice to the browser in order: instant prepared clips, and
streamed follow-up questions whose audio starts while the text is still being written, with nothing overlapping.

## Scope

- `createVoiceOutput({send, tts, clips, now, logger})` where `send` writes socket frames (JSON or binary) and `clips`
  is the `Map<key, Buffer>` from `loadAssignmentAudio`.
- `playClip(key) → audioId`: sends `audio.start {audioId, kind: "ack"|"prepared"}`, the MP3 bytes (chunked ≤ 32 KB),
  `audio.end`. Unknown key → logs and resolves without sound.
- `startStream() → {pushText, finish, cancel, audioId}`: opens a TTS stream, sends `audio.start {kind: "stream"}` on the
  first audio chunk, forwards chunks as binary frames, `audio.end` when the provider is done. If the TTS stream errors
  before any audio, plays the prepared `generic_probe_why` clip instead and reports `fallbackUsed`.
- Ordering queue: items play strictly in order (ack clip, then stream); a stream's audio is buffered while an earlier
  item is still being sent. `cancelAll()` stops everything (used on leave / disconnect / time up).
- Records `firstAudioSentAt` per item and exposes `waitPlayed(audioId)` resolved by `notePlayed(audioId)` (called by
  the socket on `audio.played`), with a timeout of the clip's duration + 3 s.
- Ack choice helper `nextAck()`: rotates `ack_1..ack_4`, never the same twice in a row.

## Explicit non-scope

- Deciding what to say → specs 10, 11. Socket framing / session → spec 22. Browser playback → spec 24.

## Reuse first

- `ttsProvider.openStream` and the clip map; do not call ElevenLabs here directly.

## Steps

1. Implement with an injected `send` and fake TTS. 2. Tests.

## Done when

- [x] `node --import tsx --test tests/vivaVoiceOutput.test.ts` passes: an ack clip is fully sent before stream audio
      even when the stream produces audio first; frames for one item are `audio.start` → binary → `audio.end`; a TTS
      error before audio plays `generic_probe_why` and reports `fallbackUsed`; `cancelAll` stops further frames;
      `nextAck` never repeats consecutively; `waitPlayed` resolves on `notePlayed` and times out otherwise. [unit]
- [x] `npm test` (server) passes with 0 failures; count in the Log. [unit]
- [x] `specs/inventory/20-voice-output.md` lists the exports. [static]
- [x] `npm run typecheck` passes with 0 errors. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Added a per-session voice queue for prepared clips and streamed follow-ups. It limits
  binary frames to 32 KiB, falls back to `generic_probe_why` before any stream audio, records the first binary
  send and browser acknowledgement times, and supports cancelling queued audio before sending a closing clip.
- The prepared-audio loader supplies MP3 buffers without the stored duration. The playback deadline uses the
  duration estimated from the configured 64 kbps format plus 3 seconds, starting when `audio.end` is sent.
  The stream keeps the provider's first-audio timeout and adds a 15-second overall deadline so a stalled
  provider releases the queue after partial audio. Partial output ends under the same audio ID.
- All **10 focused tests** and **305 server unit tests** passed with zero failures. Server typecheck, standalone
  test-file typecheck, and build passed. The server has no lint script. This spec has no requirements-tagged
  checks. Spec 06's live playback check remains deferred. Deferred: needs ElevenLabs API key and voice ID.
  GitHub issue and PR steps were skipped because the repository has no remote.
