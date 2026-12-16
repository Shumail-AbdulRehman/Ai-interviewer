# Spec 38 — Mark abandoned attempts recovered during reservation

**Status:** Done
**Depends on:** 23
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `specs/inventory/38-abandoned-attempt-marking.md`
**Reuses:** `server/src/services/studentAttemptRecovery.service.ts`, `server/src/services/attemptReservation.service.ts`, `server/src/viva/jobs/completeAttempt.ts`, `server/src/viva/jobs/sweepAbandoned.ts`, `server/tests/vivaCompleteAttempt.test.ts`, `server/tests/vivaMarkAttemptJob.test.ts`

## Goal

Preserve marking when a new reservation recovers a student's expired Viva attempt before the worker sweep.
Reservation recovery currently writes `ABANDONED` without an evaluation or outbox row, and the sweep selects
only `IN_PROGRESS` attempts.

## Scope

- Have Viva reservation recovery reuse the existing transactional completion path for expired attempts that
  started. Recover stranded, unmarked Viva attempts already written as `ABANDONED`.
- This spec may edit the referenced recovery, reservation and Viva completion modules and their tests.
  Preserve lease fencing, generation checks, and idempotency under concurrent recovery and sweep.

## Explicit non-scope

- Provider, scoring, slot and UI changes stay with specs 05–10 and 31. Keep never-started reservation expiry and the legacy CV flow.

## Steps

1. Trace the per-student recovery trigger and share the Viva expiry predicate and completion transaction.
2. Handle previously stranded rows without requeuing attempts that already have evaluation work.
3. Add regression tests for reservation-first recovery, sweep-first recovery and duplicate recovery.

## Done when

- [x] Fake-database tests show one marking generation and outbox row when either recovery path wins, and cover
      previously abandoned Viva rows and untouched never-started reservations. [unit]
- [x] The full server unit suite, typecheck and build pass. [static]

## Log

- **2026-12-11** — Student reservation cleanup and the worker sweep now share the Viva abandonment predicate and
  transactional completion. The conditional write rechecks deadlines, lease eligibility, and the absence of an
  evaluation or outbox event before closing the attempt and queuing generation 1. This also repairs started Viva
  attempts stranded as `ABANDONED`, preserving their stored end time, existing primary attempt, and any newer
  participant completion timestamp.
- The two paths previously disagreed on the hard deadline. Viva reservation cleanup now uses the worker's existing
  two-minute grace after `finishBy`. Legacy assignment recovery retains its 30-second grace, and never-started
  reservations retain their existing expiry behavior.
- All 21 focused server tests and all 295 server unit tests passed with zero failures and zero skips. Server
  typecheck, focused test typecheck, and build passed. Only the server package was touched. There are no tagged
  checks to defer. GitHub issue and PR steps were skipped because the repository has no remote.
