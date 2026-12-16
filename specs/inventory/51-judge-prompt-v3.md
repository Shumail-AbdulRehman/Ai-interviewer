### `viva-judge-v3-prompt`
`server/src/viva/live/judgePrompt.ts` — `buildJudgePrompt` accepts `JudgeInput` with the current question, intent hint, requested output language, speech script, examiner gender, student first name, and optional policy-selected `nextTopic` name.
**Use instead of:** reconstructing the current question from transcript history or building a separate model prompt for clarification.
**Added by:** spec 51.

### `viva-judge-v3-stream`
`server/src/viva/live/judgeStream.ts` and `server/src/viva/live/judgePrompt.ts` — `JudgeHeader` carries the optional validated acknowledgement. The stream checks wording, length, and requested language before publishing question text. `onDone` also carries a validated transition when policy supplies a next topic and the header selects `next_topic`.
**Use instead of:** parsing model deltas or validating generated examiner lines in the socket.
**Added by:** spec 51.

### `viva-judge-v3-tests`
`server/tests/vivaJudgeStream.test.ts` — Verifies bounded context, intent and acknowledgement parsing, clarification, topic transitions, and question wording and language across stream chunks.
**Use instead of:** live provider calls to verify the judge protocol and fallback boundaries.
**Added by:** spec 51.
