# Spec 05 — STT semantic turn detection

**Status:** Done
**Depends on:** Spec 00
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/src/services/elevenLabsRealtimeStt.service.ts`, `server/tests/elevenLabsRealtimeStt.test.ts`, `specs/inventory/05-stt-turn-prediction.md`
**Reuses:** `INVENTORY.md#realtime-stt`, `docs/research/latency-and-turn-detection.md`, `ARCHITECTURE.md#configuration`

## Goal

The realtime STT stream ends a student's turn on **meaning**, not just silence: `scribe_v3_live` with
`commit_strategy=turn_prediction`, partials carry `turn_probability`, VAD stays as a configurable fallback, and nothing
waits on transcript rewriting.

## Scope

- Model from `ELEVENLABS_STT_MODEL` (default `scribe_v3_live`); commit strategy from `ELEVENLABS_COMMIT_STRATEGY`
  (`turn_prediction` default, `vad` fallback); `ELEVENLABS_VAD_SILENCE_SECONDS` default 0.8, allowed 0.3–3.0. Always
  set the commit strategy explicitly (the provider default is documented as manual).
- Partial callback gains the turn probability when present: `onPartial(text, turnProbability | null)`.
- New callback `onTurnCommitted(text)` fired when the provider commits on its own (turn prediction or VAD), so the
  socket does not need to poll.
- Remove the Roman-Urdu `transcript_edit` and its 1.2 s wait from the live path (`ELEVENLABS_ROMAN_URDU_TRANSCRIPTS`
  is ignored here; display conversion moves to marking time, spec 12).
- If the provider rejects `turn_prediction` for the configured model, log once and reconnect with `vad`.
- Keep the existing public API shape otherwise (open, send, commit, close, failure callbacks) so the legacy socket keeps
  compiling until spec 23 deletes it.

## Explicit non-scope

- Speculative judging on partials → specs 11 and 22. Batch fallback transcription changes → none (reuse as is).
- Any socket protocol change → spec 22.

## Reuse first

- Extend the existing service; do not create a second STT client. Keep `ws` (installed); no ElevenLabs SDK.

## Steps

1. Read the current ElevenLabs realtime STT docs (commit strategies, partial event fields, error for unsupported
   strategy). Record URL + date in the Log; correct any parameter name in this spec that differs.
2. Implement the config, callbacks, fallback and removal above.
3. Extend `tests/elevenLabsRealtimeStt.test.ts` with a fake websocket server/fake socket factory.

## Done when

- [x] `node --import tsx --test tests/elevenLabsRealtimeStt.test.ts` passes: the connection URL carries
      `model_id=scribe_v3_live` and `commit_strategy=turn_prediction` by default; `vad` + 0.8 when configured; a
      partial with `turn_probability` 0.93 reaches `onPartial` with 0.93; a provider commit fires `onTurnCommitted`; an
      "unsupported strategy" error triggers one reconnect with `vad`; no `transcript_edit` parameter is sent. [unit]
- [x] `npm test` (server) passes with 0 failures; count in the Log. [unit]
- [x] `specs/inventory/05-stt-turn-prediction.md` records the new callbacks and env vars. [static]
- [x] `npm run typecheck` passes with 0 errors. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Extended the existing `ws` service with Scribe v3 Live defaults, partial turn probabilities, automatic
  commit notification, and a single VAD retry when the provider rejects the strategy during session setup. The optional
  `onTurnCommitted` callback coexists with the legacy callback. Manual commits resolve through `commit()`. Removed live
  transcript edits and return the raw committed transcript in both fields of the existing result.
  - Verified the [ElevenLabs realtime API reference](https://elevenlabs.io/docs/api-reference/speech-to-text/v-1-speech-to-text-realtime),
    [commit strategies guide](https://elevenlabs.io/docs/eleven-api/guides/how-to/speech-to-text/realtime/transcripts-and-commit-strategies),
    and [event reference](https://elevenlabs.io/docs/eleven-api/guides/how-to/speech-to-text/realtime/event-reference)
    on 2026-12-11. The current guide and reference document a manual default. The October changelog describes a different
    default. The connection always sets the strategy explicitly. The API reference specifies `sample_rate` and a boolean
    `commit` on each audio frame, so both are sent. No spec parameter names needed correction.
  - Verified 9 STT unit tests and all 128 server unit tests, with 0 failures. Server typecheck and build passed.
  - No spec deviations. Deferred: needs real ElevenLabs credentials and recorded audio for live-provider verification.
    GitHub issue and PR steps were skipped because the repository has no remote.
