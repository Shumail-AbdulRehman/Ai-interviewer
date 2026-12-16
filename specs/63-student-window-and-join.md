# Spec 63 — Student window states and joining any time

**Status:** Done
**Depends on:** 62
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/tests/studentWindow.test.ts`, `specs/inventory/63-student-window-and-join.md`
**Reuses:** `server/src/viva/student/studentInterviews.ts`, `server/src/viva/student/joinInterview.ts`, `server/src/services/interviewPolicy.service.ts`, `server/src/services/attemptReservation.service.ts`, `server/src/viva/contracts/dto.ts`

## Goal

Let a student start whenever they are ready before the deadline, and see a retake when the teacher gives one.

## Scope

- My interviews no longer requires a slot time. Per assignment, show the newest usable grant with: window opens,
  window closes, whether it is a retake, and a state: `preparing` (not open yet), `open`, `in_progress`
  (resumable), `done`, `closed` (deadline passed, nothing usable), `retake_open`.
- Sort by the soonest closing open window first, then the rest.
- Joining is allowed any time inside an open grant with attempts left; outside it, return the existing
  not-open / closed errors.
- Slot-based grants from older assignments still list and join within their own window.
- This spec may edit these existing files and their unit tests: `server/src/viva/student/studentInterviews.ts`,
  `server/src/viva/student/joinInterview.ts`, `server/src/services/interviewPolicy.service.ts`,
  `server/src/services/attemptReservation.service.ts`, `server/src/viva/contracts/dto.ts`.
- The join ticket must also activate on `/ws/interview`. This spec may update the grant selection and admission
  checks in `server/src/viva/live/session.default.ts` and the activation fixture in `server/tests/vivaSession.test.ts`
  to match the existing student join rules.

## Explicit non-scope

- The student page UI → spec 73.

## Steps

1. Read the reused files and spec 59.
2. Write failing unit tests for each scope bullet, then implement until they pass.
3. Run the whole server unit suite, typecheck and build; record results in the Log.

## Done when

- [x] An open grant lists as `open` with its closing time and can be joined at any time inside it. [unit]
- [x] After the deadline with no retake the state is `closed` and joining is refused. [unit]
- [x] A retake given after the deadline lists as `retake_open` and can be joined until its closing time. [unit]
- [x] An old slot grant still lists and joins inside its window. [unit]
- [x] `cd server && npm test && npm run typecheck && npm run build` pass. [static]

## Log

- **2026-12-13** — Student cards and HTTP join now share grant selection with the reservation transaction. Cards
  show the six window states, effective cutoff and retake flag. Open cards sort first by effective cutoff.
  A pending assignment can show `preparing` before publication creates its grant. It has no opening timestamp yet.
  A published assignment without a grant at its deadline appears `closed`. The original grant uses the earlier of
  its stored close and the assignment deadline. Retakes use their own close. START opens inclusively and closes
  exclusively, and a retry ticket expires by the same cutoff. RESUME retains the two attempt deadlines.
- A legacy slot still supersedes older slots on the assignment, as required by the existing activation check.
  New window grants are chosen newest first among usable windows. An expired retake can fall back to a completed
  original. An exhausted grant with no completed or resumable attempt shows `closed`, even before the cutoff,
  because the card has no separate unavailable state. Its join response keeps `INTERVIEW_UNAVAILABLE` inside the
  window. The server keeps nullable `slotStartsAt` for legacy display. The client contract remains scoped to spec 64.
- HTTP list and join tests pass for slotless originals and retakes. Live activation remains blocked by
  `server/src/viva/live/session.default.ts`, which explicitly filters both the attempt grant and current grant list
  on `slotStartsAt` being non-null. A fake-database probe through the production activation service reproduced
  `TICKET_INVALID` for both grant types. Spec 61's Log anticipates the socket change in spec 63, but spec 63's Scope
  excludes the activation file and its tests. The two slotless join criteria remain open pending that scope change.
- All 44 focused tests passed, including 9 new tests. All 517 server unit tests passed with zero failures or skips.
  Server typecheck and build passed. The two student test files passed a standalone strict typecheck. Including
  `vivaContracts.test.ts` in that optional command exposed its existing `_JSONSchema.default` typing error in the
  judge schema test. The spec validator reported zero errors and 109 advisory warnings. The server is the only
  package touched and has no lint command. No `[requires: …]` checks were listed. GitHub issue and PR steps were
  skipped because the repository has no remote.
- **2026-12-13** — Resolved the conflict between the join requirement and the file list by adding only the existing
  activation adapter and its test fixture to Scope. `/ws/interview` now uses the same grant selection and START
  admission checks as student listing and reservation, including the original deadline, the independent retake
  cutoff and supersession of older legacy slots. RESUME continues to use the attempt's deadlines. Ticket ownership,
  single-use consumption, and socket epoch and lease checks still apply.
- Four activation regressions reproduced the old slot requirement before the fix. Afterward, all 83 focused server
  tests passed, including 11 student-window tests. They cover the join-ticket handoff for slotless originals,
  post-deadline retakes and legacy slots, refusal at each cutoff, supersession, revocation and resume after the
  deadline. All 519 server unit tests passed with zero failures or skips. Server typecheck and build passed. The
  spec validator reported zero errors and 110 warnings, including the expected missing-issue warning when this
  spec moved to Done. The server is the only package touched. There were no tagged checks to defer. GitHub issue
  and PR steps were skipped because the repository has no remote.
