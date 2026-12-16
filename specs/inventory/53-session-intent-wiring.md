### `viva-session-intent-routing`
`server/src/viva/live/session.ts` and `server/src/websocket/viva.socket.ts` — Apply the shared intent and interview policy to committed speech and the two live controls. Select examiner speech and question clips, publish caption actions, and retain one streamed question for verbatim replay through the voice queue.
**Use instead of:** classifying controls, selecting speech, or replaying audio separately in the WebSocket handler.
**Added by:** spec 53.

### `viva-session-grace-and-persona`
`server/src/viva/live/session.ts`, `server/src/viva/live/session.default.ts`, and `server/src/config/env.ts` — Configure `VIVA_TURN_GRACE_MS` and `VIVA_EXAMINER_LANGUAGE`, merge resumed speech after a provisional commit, and pass the profile first name and configured examiner preferences into the session.
**Use instead of:** separate timers for turn merging or separate sources of examiner language and name.
**Added by:** spec 53.

### `viva-non-answer-transcript-evidence`
`server/src/viva/live/session.ts` and `server/src/viva/marking/markAttempt.ts` — Store explicit non-answer intent in message timing with a null live verdict. Exclude those rows from the marking prompt and verified evidence while preserving their transcript sequences.
**Use instead of:** inferring evidence eligibility from a nullable verdict or filtering the stored transcript.
**Added by:** spec 53.

### `viva-session-intent-tests`
`server/tests/vivaSession.test.ts` and `server/tests/vivaMarkAttempt.test.ts` — Verify the intent paths, socket controls, timed speech merge, bilingual examiner output, and evidence exclusion with virtual time and fake providers.
**Use instead of:** using a live interview or provider account to verify session control and marking orchestration.
**Added by:** spec 53.
