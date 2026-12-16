### `viva-examiner-prompt`
`server/src/viva/live/examinerPrompt.ts` — The examiner's instructions and compact input, and `checkSpokenLine`, which checks the opening clause and the question separately.
**Use instead of:** another live prompt.
**Added by:** spec 91.

### `viva-wording`
`server/src/viva/live/wording.ts` — Shared checks for neutral, well-formed questions in both languages, and `fitText`.
**Use instead of:** copying question checks into guide or live code.
**Added by:** spec 91.

### `viva-hints`
`server/src/viva/live/hints.ts` — `revealsPoint` finds a question that gives away an understanding point.
**Use instead of:** a word list per topic.
**Added by:** spec 91.
