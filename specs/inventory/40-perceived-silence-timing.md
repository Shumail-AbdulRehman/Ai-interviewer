### `viva-browser-playback-onset`
`client/src/lib/mp3Playback.ts`, `client/src/hooks/useVivaVoice.ts`, and `specs/ARCHITECTURE.md#live-socket-protocol` — Report each clip's first browser playback onset and the elapsed time since the last loud microphone chunk on the same browser clock.
**Use instead of:** inferring onset from MP3 delivery or the completion acknowledgement.
**Added by:** spec 40.

### `viva-turn-playback-timing`
`server/src/viva/audio/voiceOutput.ts` and `server/src/viva/live/session.ts` — Match `audio.started` by audio ID and record `firstPlayback` and `responsePlayback` in the existing answer timing JSON and turn log.
**Use instead of:** subtracting across server and browser clocks or adding a second turn timing store.
**Added by:** spec 40.

### `viva-perceived-silence-report`
`docs/research/viva-perceived-silence.md` — Defines the sample basis and exclusions and aggregates interview logs using the existing percentile helper.
**Use instead of:** evaluating browser silence from the provider-only latency spike.
**Added by:** spec 40.
