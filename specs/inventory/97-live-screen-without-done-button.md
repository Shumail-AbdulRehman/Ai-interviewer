### `viva-mic-open`
`client/src/lib/vivaSessionReducer.ts` — `vivaSessionFlags(state).micOpen` is true from the student's turn until the examiner's first sound.
**Use instead of:** deciding in a component when to send audio.
**Added by:** spec 97.

### `viva-live-guidance`
`client/src/lib/liveViewModel.ts` — `liveGuidance` gives the words under the speaker, the two controls and the time cue.
**Use instead of:** status text in the page.
**Added by:** spec 97.
