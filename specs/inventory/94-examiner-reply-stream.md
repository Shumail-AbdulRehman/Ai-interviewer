### `viva-examiner-turn`
`server/src/viva/live/examinerTurn.ts` — One streamed model call per answer: decision, checked spoken line, then point updates. `examinerTurn.default.ts` connects it to the configured model.
**Use instead of:** calling the model from the session.
**Added by:** spec 94.

### `viva-replay-event`
`server/src/viva/live/replayEvent.ts` — An event that late listeners still receive.
**Use instead of:** buffering events by hand.
**Added by:** spec 94.

### `viva-can-reuse`
`server/src/viva/live/speculativeJudge.ts` — `canReuse` says whether an early reply still fits the final answer.
**Use instead of:** comparing transcripts as plain text.
**Added by:** spec 94.
