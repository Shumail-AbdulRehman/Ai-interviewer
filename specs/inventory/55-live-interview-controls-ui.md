### `viva-live-interview-guidance`
`client/src/pages/student/LiveInterview.tsx` — Renders the pre-start guidance, repeat and think-time buttons, current question, examiner action caption, and one-minute cue in the existing live screen.
**Use instead of:** rendering separate live session controls or deriving captions from the student transcript.
**Added by:** spec 55.

### `viva-live-guidance-model`
`client/src/lib/liveViewModel.ts` — `liveGuidance` determines when to show question requests, presents the hook's control flags and action caption, and derives the clock-based cue. `spokenTextRuns` adds language and direction attributes using shared transcript segmentation.
**Use instead of:** rebuilding listening guards, action captions, time cue boundaries, or Urdu-script detection in the live page.
**Added by:** spec 55.

### `viva-live-guidance-tests`
`client/tests/liveViewModel.test.ts` — Covers question request visibility and enablement across phases, playback guards, all examiner action captions, mixed-script attributes, and final-minute boundaries.
**Use instead of:** depending on a live provider to verify interview presentation rules.
**Added by:** spec 55.
