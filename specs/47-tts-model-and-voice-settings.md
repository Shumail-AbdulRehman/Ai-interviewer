# Spec 47 — Urdu-capable TTS model and voice settings

**Status:** Done
**Depends on:** 45
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `specs/inventory/47-tts-model-and-voice-settings.md`
**Reuses:** `docs/research/live-interview-research.md`, `docs/planning/tts-check/REPORT.md`, `server/src/viva/audio/ttsProvider.ts`, `server/src/viva/audio/ttsProvider.default.ts`, `server/src/viva/audio/preparedAudio.ts`, `server/src/config/env.ts`, `server/.env.example`, `server/tests/vivaTtsProvider.test.ts`, `server/tests/vivaPreparedAudio.test.ts`

## Goal

Make the examiner's voice able to speak Urdu naturally: switch to an Urdu-capable low-latency ElevenLabs model and
send deliberate voice settings, without breaking streaming or cached clips.

## Scope

- Check ElevenLabs' current TTS WebSocket (`stream-input`) and HTTP API references for `eleven_v4_turbo`. If it
  streams over `stream-input`, make it the default `ELEVENLABS_TTS_MODEL`; otherwise use
  `eleven_v3_conversational`. Record the evidence (URL, date) in the Log.
- Add config with safe defaults and document them in `.env.example`: `ELEVENLABS_VOICE_STABILITY`,
  `ELEVENLABS_VOICE_SIMILARITY`, `ELEVENLABS_VOICE_STYLE`, `ELEVENLABS_VOICE_SPEED`,
  `ELEVENLABS_LANGUAGE_CODE` (default `ur`, sent only if the model accepts it), `VIVA_EXAMINER_GENDER`
  (`female|male|neutral`, default `neutral`), `VIVA_SPEECH_SCRIPT` (`roman|urdu`, default `roman`). Send the voice
  settings on both HTTP and WebSocket paths. Use the provider's text normalisation `auto`.
- Larger first WebSocket chunk: do not flush a bare clause; flush at the first sentence end or ~12 words so the
  voice has sentence context.
- Fix the cache key: prepared audio lookup must include the model id and voice settings so a model or setting
  change regenerates greetings and openers instead of mixing voices.
- This spec may edit these existing files and their unit tests: `server/src/viva/audio/ttsProvider.ts`, `server/src/viva/audio/ttsProvider.default.ts`, `server/src/viva/audio/preparedAudio.ts`, `server/src/config/env.ts`, `server/.env.example`, `server/tests/vivaTtsProvider.test.ts`, `server/tests/vivaPreparedAudio.test.ts`.

## Explicit non-scope

- Choosing the voice → spec 48. Phrase wording → spec 52. Provider change away from ElevenLabs → spec 45 (decided).

## Steps

1. Read the cited diagnosis and spec 45 decisions; confirm current behaviour in the reused files.
2. Write failing unit tests for the scope bullets, then implement until they pass.
3. Run the whole unit suite, typecheck and build; record results and deferrals in the Log.

## Done when

- [x] Tests (fake HTTP/WebSocket) show model id, voice settings and language code are sent on both paths, and
      language code is omitted for models that reject it. [unit]
- [x] Prepared audio is regenerated when model or settings change, reused when unchanged. [unit]
- [x] First streamed chunk waits for a sentence end or word threshold. [unit]
- [x] Server typecheck, `npm test` and build pass. [static]

## Log

- **2026-12-12** — Defaulted Viva to `eleven_v3_conversational` as specified when v4 Turbo is unavailable on the
  Text to Speech socket. Reviewed the [TTS WebSocket reference](https://elevenlabs.io/docs/api-reference/text-to-speech/v-1-text-to-speech-voice-id-stream-input),
  [TTS HTTP reference](https://elevenlabs.io/docs/api-reference/text-to-speech/convert),
  [WebSocket comparison](https://elevenlabs.io/docs/eleven-api/guides/how-to/websockets/tts-vs-ttd-websockets),
  and [model and language reference](https://elevenlabs.io/docs/overview/models) on 2026-12-12. Both v4 Turbo and v3
  Conversational require the dialogue WebSocket. `ttsProvider.ts` adapts the existing stream interface to that
  endpoint and uses dialogue HTTP for prepared clips. Classic model overrides keep their existing TTS endpoints.
- Both transports ask for automatic text normalization and send a language code only for supported model-language
  pairs. Dialogue HTTP accepts `settings.stability` and `settings.similarity`, and the dialogue WebSocket accepts
  `voice_settings.stability` and `voice_settings.similarity_boost`. Style and speed are configurable and sent with
  classic TTS requests. The dialogue schemas do not expose those fields. The first socket flush waits for sentence
  punctuation, 12 words, or the end of a shorter question. The existing first-audio timeout and cancellation still apply.
  Gender and speech script are validated configuration for the later phrase and audition specs.
  [Dialogue HTTP schema](https://elevenlabs.io/docs/api-reference/text-to-dialogue/convert.md)
  [Dialogue WebSocket reference](https://elevenlabs.io/docs/api-reference/text-to-dialogue/ttd-websocket)
- The prepared store prefixes `textHash` with a deterministic model, language and settings hash so both existing
  unique indexes can retain several profiles. Its queries also match the model and voice IDs. The production store
  takes profile metadata directly from the provider that synthesizes clips. Already-published assignments with older
  clips need an offline refresh using
  `ensureGlobalPhrases()` and `prepareAssignmentAudio({ assignmentId, guide })` under the new settings before rollout.
  Live loading only selects clips for the configured profile, preserving the invariant that fixed speech is prepared
  outside the interview. The general configuration table in `ARCHITECTURE.md` still lists the historical spec 06 default.
- The focused run passed 12 TTS tests, 12 prepared-audio tests, and 4 wiring tests. Updated the existing environment
  unit assertion in `server/tests/vivaWiring.test.ts` to reflect the changed default. All 414 server unit tests,
  `npm run typecheck`, `npm run build`, and a strict typecheck of the three focused test files passed. The repository
  has no GitHub remote.
- Deferred: needs ElevenLabs API key, voice ID, and listening verification for live Urdu pronunciation and latency.
  Deferred: needs the deployment database, ElevenLabs and Cloudinary credentials to refresh already-published clips.

