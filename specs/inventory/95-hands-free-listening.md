### `viva-hands-free-session`
`server/src/viva/live/session.ts` — Connects transcription, end of answer, reply and voice. New words before the examiner's first sound join the same answer.
**Use instead of:** a second turn loop.
**Added by:** spec 95.

### `viva-session-harness`
`server/tests/vivaSessionHarness.ts` — Fake clock, transcription, voice and replies around the real session.
**Use instead of:** building session fakes in each test.
**Added by:** spec 95.
