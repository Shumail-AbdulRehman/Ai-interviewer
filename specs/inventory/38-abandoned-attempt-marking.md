### `viva-reservation-abandonment-recovery`
`server/src/services/studentAttemptRecovery.service.ts` and `server/src/services/attemptReservation.service.ts` — Run student-scoped Viva abandonment recovery before reserving an attempt.
**Use instead of:** setting expired Viva attempts to `ABANDONED` directly during reservation.
**Added by:** spec 38.

### `viva-abandoned-attempt-marking`
`server/src/viva/jobs/completeAttempt.ts` and `server/src/viva/jobs/sweepAbandoned.ts` — Share eligibility for started, expired Viva attempts and stranded `ABANDONED` attempts with no marking work, then finalize and enqueue marking in one transaction.
**Use instead of:** a separate repair job or independent marking writes during reservation.
**Added by:** spec 38.

### `viva-abandonment-recovery-tests`
`server/tests/vivaCompleteAttempt.test.ts` and `server/tests/vivaMarkAttemptJob.test.ts` — Verify recovery order, duplicate scans, stranded rows, rollback, leases, and never-started reservation expiry using fake databases.
**Use instead of:** a live database for the unit checks of reservation and sweep coordination.
**Added by:** spec 38.
