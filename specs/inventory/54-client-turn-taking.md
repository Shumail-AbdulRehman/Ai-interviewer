### `viva-client-speech-capture`
`client/src/lib/vivaSessionReducer.ts` and `client/src/hooks/useVivaVoice.ts` — Gate short, quiet PCM onsets with pre-roll, forward continued speech during the server's provisional commit, and mute on examiner audio.
**Use instead of:** adding a second microphone gate or scheduling the server's grace window in the browser.
**Added by:** spec 54.

### `viva-client-turn-controls`
`client/src/hooks/useVivaVoice.ts` — Call `requestRepeat()` and `requestTime()` with the corresponding `canRequestRepeat` and `canRequestTime` flags. Read the server's `action` and its `actionCaption` for examiner status.
**Use instead of:** sending controls directly from a page or inferring examiner actions from transcript text.
**Added by:** spec 54.

### `viva-client-turn-taking-tests`
`client/tests/vivaSessionReducer.test.ts` — Verifies the onset and pre-roll gate, grace-window frame sequence, audio-start mute, control debounce, and action captions.
**Use instead of:** requiring microphone hardware or a live provider to verify client turn-taking logic.
**Added by:** spec 54.
