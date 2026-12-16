### `viva-live-topic-progress`
`specs/ARCHITECTURE.md#live-socket-protocol`, `server/src/viva/live/session.ts`, and `client/src/lib/vivaSessionReducer.ts` — Define, send, and apply `topic.progress {topicIndex}` before the next topic's opening question. The frame carries a one-based index bounded by the count from `ready`.
**Use instead of:** inferring topic changes from question text or reconnecting to refresh the topic counter.
**Added by:** spec 35.

### `viva-live-topic-progress-tests`
`server/tests/vivaSession.test.ts` and `client/tests/vivaSessionReducer.test.ts` — Verify frame ordering and same-topic suppression, plus index conversion, bounds, and preservation of other client session state.
**Use instead of:** relying on an external provider or a browser to verify the frame and reducer rules.
**Added by:** spec 35.
