### `viva-tts-voice-configuration`
`server/src/config/env.ts` and `server/.env.example` — Validate and document the examiner model, voice settings, language, gender, and speech script.
**Use instead of:** independently parsing Viva voice environment variables.
**Added by:** spec 47.

### `viva-tts-dialogue-transport`
`server/src/viva/audio/ttsProvider.ts` and `ttsProvider.default.ts` — Route dialogue models to documented HTTP and WebSocket endpoints with supported voice settings and a sentence-or-word-count first flush. The default instance exposes `voiceProfile` for prepared audio.
**Use instead of:** direct ElevenLabs dialogue requests or separate voice configuration for prepared clips.
**Added by:** spec 47.

### `viva-prepared-audio-profile`
`server/src/viva/audio/preparedAudio.ts` — Scope clip identity to the text, voice, model, language and voice settings via the existing `PreparedAudio` indexes.
**Use instead of:** selecting an older clip solely by text and voice or adding another audio store.
**Added by:** spec 47.

### `viva-tts-voice-profile-tests`
`server/tests/vivaTtsProvider.test.ts`, `vivaPreparedAudio.test.ts`, and `vivaWiring.test.ts` — Verify request payloads, supported language overrides, stream flushing, profile cache reuse and configuration defaults with fakes.
**Use instead of:** calling providers or a database to verify the request shapes and cache identity.
**Added by:** spec 47.
