# Spec 21 — Mark-attempt job and attempt completion

**Status:** Done
**Depends on:** Spec 12
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/src/viva/jobs/markAttemptJob.ts`, `server/src/viva/jobs/completeAttempt.ts`, `server/src/viva/jobs/sweepAbandoned.ts`, `server/tests/vivaMarkAttemptJob.test.ts`, `server/tests/vivaCompleteAttempt.test.ts`, `server/src/jobs/outboxDispatcher.ts`, `specs/inventory/21-mark-attempt-job.md`
**Reuses:** `server/src/viva/marking/markAttempt.ts`, `server/src/viva/queues.ts`, `INVENTORY.md#evaluation-outbox`, `INVENTORY.md#outbox-dispatch`

## Goal

Every finished interview (completed, left, time up, abandoned after a disconnect, or technical failure) is marked
exactly once, reliably, with clear failure the teacher can retry, and nothing can leave an evaluation stuck.

## Scope

- `completeAttempt(deps)({attemptId, reason: completed|left|time|abandoned|technical_failure})`: in one transaction sets
  the attempt status (`COMPLETED` for completed/left/time/abandoned, `TECHNICAL_FAILURE` otherwise), `completedAt`,
  creates or resets the `InterviewEvaluation` (`QUEUED`, generation +1) and writes the outbox row for
  `viva.mark-attempt`. Idempotent: an already-completed attempt returns without a second row. Sets the participant's
  `primaryAttemptId` when empty.
- `markAttemptJob` handler: loads the evaluation by `{attemptId, generation}`; skips if the generation is stale or the
  status is `READY`; sets `PROCESSING`; runs `markAttempt`; on error increments `retryCount`, rethrows while < 3 (pg-boss
  backoff 30 s, 2 min), at 3 sets `FAILED` with a safe error code. No lease columns are required for correctness: the
  generation check makes duplicates harmless.
- `sweepAbandoned(deps)({now})`: attempts `IN_PROGRESS` whose `resumeUntil` (disconnect + 2 min) has passed, or whose
  `finishBy` + 2 min has passed → `completeAttempt(abandoned)`. Evaluations `QUEUED` or `PROCESSING` for > 10 minutes
  with no job → re-enqueue through the outbox (the stuck-evaluation fix). Returns counts.

## Explicit non-scope

- Registering the queue and sweep in the worker → spec 23. Calling `completeAttempt` from the socket → spec 22.
  Teacher retry endpoint → spec 18.

## Reuse first

- The existing `EvaluationOutbox` table (string `eventType`) and dispatcher: write rows with the viva mark event
  constant from `viva/queues.ts`; extend `outboxDispatcher.ts` (owned here) to route that event type to
  `viva.mark-attempt` while the old event keeps going to the old queue until spec 23 removes it. No second outbox.

## Steps

1. `completeAttempt` + tests. 2. Job handler + tests. 3. Sweep + tests. All with injected `db`, `now`, `mark`.

## Done when

- [x] `node --import tsx --test tests/vivaCompleteAttempt.test.ts` passes: each reason maps to the right status; a
      second call writes no second outbox row; the primary attempt is set once. [unit]
- [x] `node --import tsx --test tests/vivaMarkAttemptJob.test.ts` passes: a stale generation is skipped; failure 1–2
      rethrows, failure 3 sets `FAILED`; READY is never re-marked; the dispatcher routes the viva event to `viva.mark-attempt` and the old event to
      the old queue; the sweep completes an attempt 2 min after
      `resumeUntil` and re-enqueues an evaluation stuck `PROCESSING` for 11 minutes, not one stuck for 9. [unit]
- [x] `npm test` (server) passes with 0 failures; count in the Log. [unit]
- [x] `specs/inventory/21-mark-attempt-job.md` lists the functions. [static]
- [x] `npm run typecheck` passes with 0 errors. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Implemented transactional attempt completion, the generation-guarded marking handler, dual-queue
  outbox routing, and recovery for abandoned attempts and stuck marking. Completion persists the timestamp in the
  attempt's existing `endedAt` column and the participant's `completedAt` column. It assigns a primary attempt only
  when the participant has none. Marking claims `QUEUED` conditionally and uses the spec 12 marker to save results.
  The first two errors reach pg-boss as a safe `MARKING_FAILED` error. The third sets `FAILED` with the same code.
  - pg-boss 12.33.2 supports jittered exponential backoff. The 30-second base and 120-second cap give delays of
    30–60 seconds and 60–120 seconds, respectively. The job expiry is 240 seconds to accommodate both 90-second
    marking calls if quote repair is needed.
  - Following the Scope and architecture, the sweep treats `resumeUntil` as the end of the two-minute disconnect
    window. It can finish a disconnected attempt as soon as that deadline passes, including the checklist's case two
    minutes after it passes. The hard deadline is `finishBy` plus two minutes. The write rechecks expiry and the
    socket lease when applicable. The sweep scopes its scans to Viva assignments with `prepareStatus: READY`.
  - The marking sweep checks the current generation for pending outbox work and created, retrying, or active pg-boss
    jobs. For a lost job it increments the generation and inserts a new outbox row in one transaction. This preserves
    the retry count and prevents stale deliveries or writes from claiming the recovered evaluation.
  - Completion tests passed 8 of 8. Job, dispatcher and sweep tests passed 5 of 5. The full server suite passed
    318 of 318 with 0 failures and 0 skipped. Server typecheck, separate typecheck of the two test files, and build
    passed. Only the server package was touched. There are no tagged checks to defer.
  - Socket and worker wiring belong to specs 22 and 23. GitHub issue and PR steps were skipped because the repository
    has no remote.
