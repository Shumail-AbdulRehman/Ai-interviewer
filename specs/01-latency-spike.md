# Spec 01 — Live latency spike

**Status:** Done
**Depends on:** Spec 00
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/scripts/latencySpike.ts`, `server/scripts/latency-samples/README.md`, `server/tests/vivaLatencySpike.test.ts`, `docs/research/latency-spike.md`, `specs/inventory/01-latency-spike.md`
**Reuses:** `docs/research/answer-judging-latency.md`, `docs/research/latency-and-turn-detection.md`, `INVENTORY.md#realtime-stt`

## Goal

Measure, with real providers, whether the planned live path can hit < 1.0 s perceived gap p50: semantic turn
detection, a streamed judge call, and streaming TTS. Record numbers and the recommended defaults. This spec measures;
it does not build product code.

## Scope

A standalone script, run by hand, that for each recorded sample answer (WAV, Urdu/English mixed, 3 to 5 samples,
recorded by whoever runs it; the README explains how) does:

1. Streams the audio in real time (20 ms PCM16 chunks) to ElevenLabs realtime STT with `model_id=scribe_v3_live` and
   `commit_strategy=turn_prediction`; records the time of the last speech sample, every partial with its
   `turn_probability`, and the commit time. Repeats with `commit_strategy=vad` at 0.8 s for comparison.
2. When a partial first reaches turn probability ≥ 0.6, starts an OpenAI Responses **streaming** call with a fixed
   sample judge prompt (header line + one-sentence Urdu follow-up) and records first-token and header-complete times.
   Runs it for 2 candidate models given on the command line.
3. Pipes the question text deltas into ElevenLabs Flash v2.5 streaming TTS over its websocket (MP3 44.1 kHz 64 kbps)
   and records time to first audio byte.
4. Prints a table per sample and p50/p95 per stage, and writes `docs/research/latency-spike.md` (tables, model ids,
   provider doc URLs read with dates, recommendation for `VIVA_LIVE_MODEL`, VAD fallback seconds, speculation
   threshold).

Pure helpers inside the script (percentiles, stage deltas) are unit-tested.

## Explicit non-scope

- Production STT changes → spec 05. Production TTS client → spec 06. Judge prompt and parser → spec 11.
- Any change to the live socket → spec 22.

## Reuse first

- Read `server/src/services/elevenLabsRealtimeStt.service.ts` for the existing connection and auth handling, and
  reuse its URL/headers approach. Do not add an ElevenLabs SDK dependency (the script uses `ws` and `fetch`, already
  installed).
- OpenAI client from `server/src/lib/openai.ts`.

## Steps

1. Read the current ElevenLabs docs for realtime STT commit strategies and Flash v2.5 streaming input; put URLs + date
   in the Log. Confirm parameter names before coding.
2. Write the script with a `--samples <dir> --models a,b` CLI; keep timing helpers as exported pure functions.
3. Unit-test the helpers (percentiles on even/odd counts, stage deltas when a stage is missing).
4. Run it with real keys and at least 3 samples; write the research doc. If p50 perceived gap (commit → first audio,
   ack clip excluded) is above 1.5 s, say so prominently and add an Open question line in the Log for the lead.

## Done when

- [x] `node --import tsx --test tests/vivaLatencySpike.test.ts` passes: percentile and stage-delta helpers handle
      empty, odd and even inputs. [unit]
- [x] `npm test` (server) passes with 0 failures; count in the Log. [unit]
- [ ] `docs/research/latency-spike.md` has per-sample and p50/p95 tables for turn_prediction vs VAD, both models, and
      TTS first byte, with the recommended defaults. [requires: ElevenLabs API key, OpenAI API key]
- [x] `specs/inventory/01-latency-spike.md` lists the script and helpers. [static]
- [x] `npm run typecheck` passes with 0 errors. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-10** — Built the standalone benchmark, WAV recording instructions, timing tests, inventory, and research report.
  The benchmark streams 20 ms PCM16 frames using the existing STT URL and API-key header convention, and reuses the
  OpenAI singleton. It reports both commit strategies and both models, partial transcripts and probabilities, and
  first-byte timings. The repository has no Git remote, so issue and PR steps were skipped.
- Focused server unit file passed 8 tests. The full server unit suite passed 89 tests with 0 failures. Server typecheck
  and build passed. A separate strict TypeScript check covered the script and test because the server config includes
  only `src`. The CLI help command passed.
- Measurement choices: the operator trims the WAV to its last spoken sample and the script adds a paced silence tail.
  Both strategies use the same 0.8 s VAD threshold because ElevenLabs keeps VAD active with turn prediction. When
  the 0.6 threshold never triggers, the judge starts at commit. It uses each requested model's API-default reasoning
  settings because arbitrary model IDs accept different reasoning parameters. The spike captures one judge call per
  trial and flags any speculative transcript difference without rerunning the call. It measures first byte at the
  script with a preopened TTS socket and streams complete words to preserve token boundaries.
- Flash v2.5's current language list omits Urdu. The benchmark keeps the specified model and uses Roman Urdu for
  follow-ups. Urdu pronunciation and latency need a live check. No latency figures or model recommendation were
  established. [ElevenLabs model documentation](https://elevenlabs.io/docs/overview/models)
- Provider documentation read on 2026-12-10.
  - [ElevenLabs transcript and commit strategies](https://elevenlabs.io/docs/eleven-api/guides/how-to/speech-to-text/realtime/transcripts-and-commit-strategies)
  - [ElevenLabs realtime STT WebSocket](https://elevenlabs.io/docs/api-reference/speech-to-text/v-1-speech-to-text-realtime)
  - [ElevenLabs streaming TTS WebSocket](https://elevenlabs.io/docs/api-reference/text-to-speech/v-1-text-to-speech-voice-id-stream-input)
  - [ElevenLabs realtime TTS guide](https://elevenlabs.io/docs/eleven-api/guides/how-to/websockets/realtime-tts)
  - [OpenAI streaming Responses guide](https://developers.openai.com/api/docs/guides/streaming-responses)
- Deferred: needs ElevenLabs API key, OpenAI API key, an ElevenLabs voice ID, and 3 to 5 recorded Urdu/English WAV answers.
  The report currently records the methodology and deferral. The manual run will replace it with measurements and
  flag any p50 commit-to-first-byte gap above 1.5 s for the lead.
