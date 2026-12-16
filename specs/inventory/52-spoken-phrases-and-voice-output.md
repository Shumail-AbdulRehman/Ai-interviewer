### `viva-spoken-phrase-catalog`
`server/src/viva/audio/phrases.ts` — Supplies English, Roman Urdu, and Urdu-script variants for twelve families, with examiner gender where the wording calls for it. The existing prepared-audio store consumes the flat `PHRASES` catalog.
**Use instead of:** adding spoken copy to the socket or creating a second prepared-audio store.
**Added by:** spec 52.

### `viva-session-phrase-playback`
`server/src/viva/audio/voiceOutput.ts` — `prepareNamePhrases(firstName, signal)` caches the named greeting and closing at startup. `nextPhrase(family, language)` returns the clip key and spoken text with session-local rotation. `playAck(generatedAck, language)` accepts the judge's validated acknowledgement and falls back to a prepared variant when generated audio misses the deadline.
**Use instead of:** synthesizing names during a turn or managing acknowledgement order outside the voice queue.
**Added by:** spec 52.

### `viva-current-question-audio-fallback`
`server/src/viva/audio/voiceOutput.ts` — `startStream({ currentAudioId, currentClipKey, easierClipKey })` can replay the latest complete streamed question or a supplied prepared clip on failure before playback. Timing includes the fallback source for the caller to align its caption and transcript.
**Use instead of:** substituting a stand-alone generic follow-up or opening a second synthesis stream after a failure.
**Added by:** spec 52.

### `viva-spoken-output-tests`
`server/tests/vivaVoiceOutput.test.ts` — Verifies language and gender variants, rotation, per-session name caching, TTS recovery, and generated acknowledgement deadlines with fakes.
**Use instead of:** contacting a provider for phrase selection or failure-path checks.
**Added by:** spec 52.
