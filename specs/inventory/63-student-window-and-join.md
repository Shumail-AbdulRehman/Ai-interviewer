### `viva-student-window-access`
`server/src/viva/student/studentInterviews.ts` and `server/src/viva/contracts/dto.ts` — Select usable grants and project student window times, retake flag, state, and resume cutoff.
**Use instead of:** choosing a grant or calculating student window state separately in each caller.
**Added by:** spec 63.

### `viva-window-reservation`
`server/src/viva/student/joinInterview.ts` and `server/src/services/attemptReservation.service.ts` — Use the shared access decision before issuing tickets, with `createAttemptReservation` providing a fake database seam for the reservation transaction.
**Use instead of:** adding a second reservation flow or minting a separate START ticket in the route.
**Added by:** spec 63.

### `viva-window-activation`
`server/src/viva/live/session.default.ts` — Applies shared grant selection and START admission to the existing one-use WebSocket ticket for both deadline windows and legacy slots.
**Use instead of:** requiring a slot timestamp to activate a student ticket or selecting the current grant again in the transport.
**Added by:** spec 63.

### `viva-student-window-tests`
`server/tests/studentWindow.test.ts` — Verifies card states, deadline and retake boundaries, legacy slots, reservation retries, and the handoff from join tickets to socket activation and resume.
**Use instead of:** running a live database or speech provider to check student admission and ticket activation.
**Added by:** spec 63.
