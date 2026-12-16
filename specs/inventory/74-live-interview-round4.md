### `viva-round4-live-interview`
`client/src/pages/student/LiveInterview.tsx` — Renders the branded session header, accessible topic progress, animated question, bilingual caption, and responsive controls from the existing live voice state. The renderable `LiveInterviewScreen` receives the voice hook's state and actions.
**Use instead of:** building a second live interview view or deriving turn and closing-window rules in a component.
**Added by:** spec 74.

### `viva-round4-examiner-mark`
`client/src/components/viva/ExaminerOrb.tsx` — Renders speaking bars, the listening ring, and thinking dots with the shared motion utilities and reduced-motion styles.
**Use instead of:** adding a separate playback or turn indicator.
**Added by:** spec 74.

### `viva-round4-live-interview-tests`
`client/tests/liveInterviewRound4.test.tsx` — Verifies the speaker and answer states, final-minute cue, header, question typography, and turn controls. The existing `client/tests/liveViewModel.test.ts` entry loads the render cases through Vite.
**Use instead of:** opening a provider connection for live interview presentation checks.
**Added by:** spec 74.
