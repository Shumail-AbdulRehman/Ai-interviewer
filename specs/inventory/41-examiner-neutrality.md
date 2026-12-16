### `viva-examiner-question-wording`
`server/src/viva/live/judgePrompt.ts` — `isNeutralExaminerQuestion` checks supported question forms in English, Roman Urdu, and Urdu script. `neutralQuestionSetupEnd` identifies a checked introductory clause that can stream early.
**Use instead of:** separate wording rules for generated openers, streamed follow-ups, and resumed questions.
**Added by:** spec 41.

### `viva-examiner-wording-boundaries`
`server/src/viva/guide/generateTopicGuide.ts`, `server/src/viva/live/judgeStream.ts`, and `server/src/viva/live/session.ts` — Reject unsupported opener wording through guide repair, gate both live output channels, and use the prepared probe for rejected stored questions.
**Use instead of:** extra provider calls or a second speech and display fallback.
**Added by:** spec 41.

### `viva-examiner-neutrality-tests`
`server/tests/vivaTopicGuide.test.ts`, `server/tests/vivaJudgeStream.test.ts`, and `server/tests/vivaSession.test.ts` — Cover guide repair, split deltas, attributed claims, early neutral streaming, and prepared fallback for live and stored questions.
**Use instead of:** provider calls to exercise wording validation or prepared fallback.
**Added by:** spec 41.
