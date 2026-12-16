### `viva-voice-audition-script`
`server/scripts/voiceAudition.ts` — Compares the five examiner samples across voice IDs, the spec 47 model and Flash v2.5, and Roman Urdu and Urdu script through the existing Viva TTS provider.
**Use instead of:** writing separate ElevenLabs synthesis calls or assembling voice comparisons by hand.
**Added by:** spec 48.

### `viva-voice-audition-page`
`docs/research/voice-audition/index.html` and `docs/research/voice-audition/README.md` — Provide the static listening comparison and instructions to generate and play the MP3 clips.
**Use instead of:** a new application route or a manual table of recordings.
**Added by:** spec 48.

### `viva-voice-audition-tests`
`server/tests/voiceAudition.test.ts` — Verify the synthesis grid, call budget, file output, page rendering, CLI input, and credential handling with fakes and local files.
**Use instead of:** calling ElevenLabs for functional verification of the audition script.
**Added by:** spec 48.
