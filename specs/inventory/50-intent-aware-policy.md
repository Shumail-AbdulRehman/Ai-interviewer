### `viva-intent-aware-policy`
`server/src/viva/live/policy.ts` — `decideTurn(state, turn)`, `InterviewTurn`, and `TurnDecision` resolve a committed turn to an examiner action and return updated policy state, the response language, and the one-minute notice flag. Pass an explicit intent for controls, a transcript for the existing matcher, or the validated judge header. Supply the detected language and whether a question to the examiner is about the process when available.
**Use instead of:** repeating intent limits, language selection, or topic transitions in the judge and socket.
**Added by:** spec 50.

### `viva-intent-aware-policy-tests`
`server/tests/vivaPolicy.test.ts` — Covers each intent across repeated turns, question and time limits, language changes, and the prepared action for uncertainty even if the judge proposes a generated probe.
**Use instead of:** running a live interview or a provider call to verify the pure policy.
**Added by:** spec 50.
