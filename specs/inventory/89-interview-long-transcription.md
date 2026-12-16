### `viva-transcript-session`
`server/src/viva/live/transcriptSession.ts` — One transcription connection for the whole interview, with keep-alive, renewal, replay after a drop, and the recorded answer for batch transcription.
**Use instead of:** opening a connection per answer.
**Added by:** spec 89.

### `continuous-stt`
`server/src/services/elevenLabsRealtimeStt.service.ts` — `openContinuousStt` is the raw connection in manual commit mode.
**Use instead of:** `new WebSocket` to the provider.
**Added by:** spec 89.
