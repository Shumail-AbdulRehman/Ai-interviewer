### `viva-turn-intent-header`
`server/src/viva/contracts/liveTurn.ts` — `turnIntentSchema`, `TurnIntent`, and the extended `liveHeaderSchema` define the eight intents and default a legacy judge header to `answer`.
**Use instead of:** separate intent vocabularies or header defaults in the judge, policy, and session.
**Added by:** spec 46.

### `viva-turn-intent-matcher`
`server/src/viva/live/turnIntent.ts` — `matchTurnIntent(transcript)` recognizes short English, Roman Urdu, Urdu-script, and mixed utterances. It returns `null` when the turn needs the judge.
**Use instead of:** substring checks or a separate model call for common spoken requests.
**Added by:** spec 46.

### `viva-turn-intent-protocol`
`server/src/viva/contracts/liveTurn.ts` and `specs/ARCHITECTURE.md#live-turn-intents` — Define `liveControlFrameSchema`, `LiveControlFrame`, `liveExaminerActionSchema`, `LiveExaminerAction`, and the optional `state.action` caption field.
**Use instead of:** independently naming repeat controls, think-time controls, and caption actions.
**Added by:** spec 46.

### `viva-turn-intent-tests`
`server/tests/vivaTurnIntent.test.ts`, `server/tests/vivaContracts.test.ts`, and `server/tests/vivaJudgeStream.test.ts` — Cover phrase matching, genuine answers with trigger words, control frames, and legacy and explicit intents in judge headers.
**Use instead of:** using a live interview to verify the matcher and header contract.
**Added by:** spec 46.
