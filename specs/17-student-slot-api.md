# Spec 17 — Student slot and join API

**Status:** Done
**Depends on:** Spec 03, Spec 09
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/src/routes/studentViva.route.ts`, `server/src/controllers/studentViva.controller.ts`, `server/src/viva/student/studentInterviews.ts`, `server/src/viva/student/joinInterview.ts`, `server/tests/vivaStudentInterviews.test.ts`, `specs/inventory/17-student-slot-api.md`
**Reuses:** `ARCHITECTURE.md#http-api-contract`, `server/src/viva/contracts/dto.ts`, `INVENTORY.md#attempt-reservation`, `INVENTORY.md#interview-ticket`, `design/v3/my-interview.html`, `design/v3/states.html`

## Goal

A student sees each viva interview with their slot and join window, and can join only inside that window, receiving the
attempt id and a one-use socket ticket.

## Scope

- `GET /student/viva` → `StudentInterviewCard[]` for the signed-in student across their classrooms: assignment
  title/course, the active grant's `slotStartsAt/opensAt/closesAt` (latest non-revoked grant; a RETAKE replaces the
  ORIGINAL), `state`: `upcoming` (before opensAt), `open` (inside window, no finished attempt), `in_progress` (an
  attempt IN_PROGRESS and resumable), `done` (attempt COMPLETED/marked; durationSec), `missed` (window closed, no
  attempt). Never includes scores (teacher-only, spec 00).
- `POST /student/viva/:assignmentId/join`: inside the window → reserve an attempt with the existing
  `reserveAssignmentAttempt` (grant = the active grant) and issue a START ticket with `issueInterviewTicket`; if an
  attempt is IN_PROGRESS and resumable → issue a RESUME ticket for it. Outside → 409 `NOT_OPEN_YET` / `WINDOW_CLOSED`;
  already done → 409 `ALREADY_DONE`. Rate limit 10/min.
- Pure state derivation in `studentInterviews.ts` (input rows, `now`), tested without a database.

## Explicit non-scope

- The socket itself → spec 22. Missed-slot detection for teachers → spec 16. Giving a new slot → spec 18.
- Student result view → spec 00 (decided: only the teacher sees marks).

## Reuse first

- `reserveAssignmentAttempt`, `issueInterviewTicket`, `AttemptPolicyError` mapping (see the existing
  `studentAttempt.controller.ts` for how errors map to HTTP). Do not write a second reservation path.

## Steps

1. Pure state derivation + tests. 2. Join service with injected reservation/ticket functions + tests. 3. Controller,
   router, router test with fakes.

## Done when

- [x] `node --import tsx --test tests/vivaStudentInterviews.test.ts` passes: each of the five states is derived at the
      right instants (−6 min upcoming, −5 open, +15:01 missed); a RETAKE grant replaces the ORIGINAL; join before the
      window → `NOT_OPEN_YET`, after → `WINDOW_CLOSED`, with a live attempt → RESUME ticket, otherwise reservation +
      START ticket; cards never contain a score field. [unit]
- [x] `npm test` (server) passes with 0 failures; count in the Log. [unit]
- [x] `specs/inventory/17-student-slot-api.md` lists routes and functions. [static]
- [x] `npm run typecheck` passes with 0 errors. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Added the student list and join router, pure card projection, and injectable join service.
  Both routes are student-only and require active classroom membership for the assignment. Cards show the
  newest non-revoked scheduled grant, sorted by start time, and include elapsed whole seconds for finished
  interviews. The query selects evaluation status alone. Production wiring lives in the owned router for
  mounting by spec 23.
  - The existing reservation already writes and returns the one-use START ticket transactionally. The join
    service returns that ticket and uses `issueInterviewTicket` for an already-live attempt with its current
    socket epoch. The existing reservation API cannot take a grant ID. If an overlapping grant or a live
    reservation on a superseded grant could make it choose the wrong slot, join returns 409 `SLOT_CHANGED`.
    The service rechecks the active grant after issuance and withholds the ticket if the grant changed.
    This check cannot undo a reservation the shared service already committed during a concurrent slot change.
  - The opening instant is inclusive and the closing instant is exclusive, matching the shared admission
    policy. Original slots also honor the existing assignment due-time cap. Resumes require both attempt
    deadlines and the active slot window to remain open.
  - All 12 focused tests and 272 server unit tests passed with zero failures or skips. Server typecheck and
    build passed. The server has no lint script. This spec has no tagged checks to defer. GitHub issue and
    PR steps were skipped because the repository has no remote.
