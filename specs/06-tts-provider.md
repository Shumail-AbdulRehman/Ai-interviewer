# Spec 06 — TTS provider (ElevenLabs Flash v2.5)

**Status:** Done
**Depends on:** Spec 00
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/src/viva/audio/ttsProvider.ts`, `server/src/viva/audio/ttsProvider.default.ts`, `server/tests/vivaTtsProvider.test.ts`, `specs/inventory/06-tts-provider.md`
**Reuses:** `docs/research/latency-and-turn-detection.md`, `ARCHITECTURE.md#seams`, `ARCHITECTURE.md#configuration`

## Goal

One TTS module with two operations: synthesise a complete text to MP3 bytes (for prepared audio), and open a streaming
session that accepts text chunks as they are generated and emits MP3 chunks as soon as the provider produces them.

## Scope

- `createTtsProvider(deps)` with `deps`: `apiKey`, `voiceId`, `modelId` (default `eleven_flash_v2_5`), `fetch`,
  `WebSocket` constructor, `now`, logger.
- `synthesize(text, {signal}) → {audio: Buffer, format: "mp3_44100_64", durationMs | null}` via the HTTP endpoint.
- `openStream({signal}) → {pushText(chunk), finish(), onAudio(cb), onDone(cb), onError(cb), cancel()}` via the
  provider's text-input streaming websocket, MP3 44.1 kHz 64 kbps output. `pushText` may be called many times before
  `finish`; the first audio chunk must be emitted without waiting for `finish`. `cancel` closes the socket and stops
  further callbacks. Reuse one connection per stream (TLS reuse noted in research).
- Text normalisation before sending (Flash does not normalise): trim, collapse whitespace, spell digits in technical
  terms as written (leave as is), strip markdown symbols.
- Timeouts: no first audio within 2 s of the first `pushText` → `onError` with code `TTS_TIMEOUT`.
- `ttsProvider.default.ts` wires env vars from `ARCHITECTURE.md#configuration`; throws a clear configuration error if
  `ELEVENLABS_VOICE_ID` is missing when first used (not at import).

## Explicit non-scope

- Storing audio files → spec 14. Sending audio to the browser → spec 20. Removing OpenAI TTS (`services/tts.service.ts`)
  → spec 23 (legacy CV may still use it; check and keep if so).

## Reuse first

- `ws` and global `fetch` are available; no new dependency. Logging style follows the existing services
  (structured `console.info/error` with codes, never transcript text).

## Steps

1. Read the current ElevenLabs docs for HTTP TTS and the text-input streaming websocket (message shapes, `flush`,
   output format names, keep-alive). URL + date in the Log; fix names here if they differ.
2. Implement with injected `fetch`/`WebSocket` so tests use fakes.
3. Tests with a fake websocket that echoes audio frames after the first text message.

## Done when

- [x] `node --import tsx --test tests/vivaTtsProvider.test.ts` passes: `synthesize` sends the voice/model/format and
      returns the bytes; a stream emits its first audio chunk after the first `pushText` and before `finish`; `cancel`
      stops callbacks and closes the socket; no audio within 2 s raises `TTS_TIMEOUT`; markdown symbols are stripped. [unit]
- [x] `npm test` (server) passes with 0 failures; count in the Log. [unit]
- [ ] A manual run synthesises one Urdu/English sentence to a playable MP3 (path in the Log). [requires: ElevenLabs API key, voice id]
- [x] `specs/inventory/06-tts-provider.md` lists the factory, both operations and the error codes. [static]
- [x] `npm run typecheck` passes with 0 errors. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Implemented injectable HTTP synthesis and one WebSocket per streamed question, with shared text
  normalization, cancellation, structured error codes, a 2-second first-audio deadline, and lazy environment wiring.
  Reviewed the [HTTP API reference](https://elevenlabs.io/docs/api-reference/text-to-speech/convert.md),
  [WebSocket API reference](https://elevenlabs.io/docs/api-reference/text-to-speech/v-1-text-to-speech-voice-id-stream-input.md),
  and [WebSocket guide](https://elevenlabs.io/docs/eleven-api/guides/how-to/websockets/realtime-tts) on 2026-12-11.
  The reference examples and schema differ on final-frame casing, so the stream accepts `isFinal` and `is_final`.
  The first nonempty chunk uses `flush: true` to bypass the provider's buffering threshold. Chunks use the
  provider's required trailing space, so callers send text at word boundaries. The empty end-of-stream frame
  drains the remaining text. Short-lived question streams use the provider's default idle timeout without
  keep-alives. HTTP synthesis reports `durationMs: null` because the endpoint returns audio bytes alone.
  No functional deviations. The TTS file passed 9 tests, the server suite passed 137 tests with 0 failures, and
  server typecheck and build passed. The repository has no GitHub remote, so issue and PR steps were skipped.
  Deferred: needs ElevenLabs API key, voice id for mixed Urdu/English synthesis and playback.
