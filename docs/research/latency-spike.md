# Live latency spike

Deferred: needs ElevenLabs API key, OpenAI API key, an ElevenLabs voice ID, and 3 to 5 recorded Urdu/English answers.
The benchmark has zero live observations. The [sample README](../../server/scripts/latency-samples/README.md)
describes how to produce the per-sample and p50/p95 tables in this file.

The planned comparison uses Scribe v3 Live (`scribe_v3_live`) with `turn_prediction` and VAD, both with a
0.8 s silence threshold. Two operator-selected OpenAI Responses models start at turn probability 0.6, or at
commit if the threshold is never reached. Flash v2.5 (`eleven_flash_v2_5`) receives streamed Roman Urdu text
and returns `mp3_44100_64`. ElevenLabs' published Flash v2.5 language list omits Urdu, so listen to sample
follow-ups before deciding whether to use the voice in production.
[ElevenLabs models](https://elevenlabs.io/docs/overview/models)

The planned 0.8 s VAD fallback and 0.6 speculation threshold are benchmark inputs. Select `VIVA_LIVE_MODEL`
after measuring the two candidates and checking follow-up quality.

## Provider documentation

- [ElevenLabs transcript and commit strategies](https://elevenlabs.io/docs/eleven-api/guides/how-to/speech-to-text/realtime/transcripts-and-commit-strategies), read 2026-12-10
- [ElevenLabs realtime STT WebSocket](https://elevenlabs.io/docs/api-reference/speech-to-text/v-1-speech-to-text-realtime), read 2026-12-10
- [ElevenLabs streaming TTS WebSocket](https://elevenlabs.io/docs/api-reference/text-to-speech/v-1-text-to-speech-voice-id-stream-input), read 2026-12-10
- [ElevenLabs realtime TTS guide](https://elevenlabs.io/docs/eleven-api/guides/how-to/websockets/realtime-tts), read 2026-12-10
- [ElevenLabs models](https://elevenlabs.io/docs/overview/models), read 2026-12-10
- [OpenAI streaming Responses guide](https://developers.openai.com/api/docs/guides/streaming-responses), read 2026-12-10
