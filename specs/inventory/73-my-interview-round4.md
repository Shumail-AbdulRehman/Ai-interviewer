### `viva-round4-my-interview`
`client/src/pages/student/MyInterview.tsx` — Renders all six student window states, the local deadline and time remaining, conversation guidance, and the matching start, retake, or rejoin action. Reuses the legacy slot and resume timing helpers.
**Use instead of:** building a second student schedule or recalculating interview admission in the UI.
**Added by:** spec 73.

### `viva-round4-setup-check`
`client/src/components/viva/SetupCheck.tsx` — Provides shared microphone, sound, and quiet-place checks with real progress and the existing input meter. Carries completed checks from My interviews to the live setup through router state.
**Use instead of:** duplicating audio previews or the readiness checklist across student screens.
**Added by:** spec 73.

### `viva-round4-my-interview-tests`
`client/tests/myInterviewRound4.test.tsx` — Checks all student window states, the legacy slot fallback, and time-left thresholds with a fixed clock and cached query data. The existing `client/tests/myInterviewModel.test.ts` entry loads these cases through Vite.
**Use instead of:** calling a live API or adding a DOM test dependency for the student window states.
**Added by:** spec 73.
