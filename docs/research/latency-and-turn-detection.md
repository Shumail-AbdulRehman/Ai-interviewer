# Latency and turn detection research (read 2026-12-10)

## Turn detection
- ElevenLabs realtime STT commit strategies: `manual`, `vad`, `turn_prediction`.
  Source: https://elevenlabs.io/docs/eleven-api/guides/how-to/speech-to-text/realtime/transcripts-and-commit-strategies (2026-12-10)
- `vad_silence_threshold_secs` API range 0.192–3.0 s (JS/React SDK 0.3–3.0). Short thresholds cut speakers off; long ones add lag. Same source.
- `turn_prediction`: server commits when a partial reaches turn_probability >= 0.9, or when the model predicts end of turn, using conversational context plus silence. **Scribe v3 Live only** (`model_id=scribe_v3_live`); other models reject it with invalid_request. Partial transcripts carry optional `turn_probability`. JS/Python SDK enums may lag — use raw query params.
  Sources: https://elevenlabs.io/docs/changelog/2026/10/12 ; transcripts guide above (2026-12-10)
- Default commit strategy is documented as `manual` (changelog wording ambiguous) — always set it explicitly.
- Current code: `scribe_v2_realtime`-style VAD, ELEVENLABS_VAD_SILENCE_SECONDS default 1.2 (server/src/services/elevenLabsRealtimeStt.service.ts, README).
- Open audio turn models (Pipecat Smart Turn v2/v3, LiveKit multilingual turn detector, NAMO, voxturn): **no confirmed Urdu support** found. Sources: https://huggingface.co/pipecat-ai/smart-turn-v2 , https://www.daily.co/blog/smart-turn-v2-faster-inference-and-13-new-languages-for-voice-ai/ , https://dev.to/sagarkava/namo-turn-detection-v1-semantic-turn-detection-for-ai-voice-agents-4deg (2026-12-10)
  → Decision: use provider turn_prediction, keep VAD fallback; do not self-host a turn model in v1.

## TTS
- OpenAI: tts-1, tts-1-hd, gpt-4o-mini-tts removed **2027-01-06**; replacement gpt-realtime-2.1-mini is Realtime-API only, not /v1/audio/speech; community reports it may alter narrated text.
  Sources: https://developers.openai.com/api/docs/guides/text-to-speech , https://developers.openai.com/api/docs/deprecations , https://community.openai.com/t/tts-shutdown-email-tts-1-gpt-4o-mini-tts-jan-6-2027-isnt-on-the-deprecations-page/1402731 (2026-12-10)
- OpenAI recommends wav/pcm for fastest response; no official TTFB numbers.
- ElevenLabs Flash v2.5: supports Urdu (32 languages), ~75 ms (marketing) / ~100 ms median; websocket bidirectional streaming; normalization disabled on Flash (normalize text upstream); TLS session reuse lowers latency.
  Sources: https://elevenlabs.io/docs/eleven-api/guides/how-to/best-practices/latency-optimization , https://elevenlabs.io/docs/help-center/other/what-languages-do-you-support , https://elevenlabs.io/blog/meet-flash (2026-12-10)
- No Urdu-specific latency/quality benchmark found → spec must include a measured spike.

## Latency budget implications (planner)
- Bank questions are fixed text → pre-synthesize audio at publish time and cache (zero TTS on the live path for BANK).
- Fast classifier on critical path (≤3 s budget) → start classification speculatively on stable partials; pre-resolve candidate next questions per action while the student speaks.
- Measure: end-of-speech → first audio byte at the browser, per turn, logged.
