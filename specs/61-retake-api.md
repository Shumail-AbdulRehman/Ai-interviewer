# Spec 61 — Teacher-chosen retakes

**Status:** Done
**Depends on:** 60
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/viva/results/retakes.ts`, `server/tests/retakes.test.ts`, `specs/inventory/61-retake-api.md`
**Reuses:** `server/src/viva/results/teacherActions.ts`, `server/src/controllers/attemptReport.controller.ts`, `server/src/routes/attemptReport.route.ts`, `server/src/viva/schedule/slots.ts`, `server/src/services/participantPolicy.service.ts`, `server/prisma/schema.prisma`

## Goal

Let a teacher give a retake to any students they choose, before or after the deadline (spec 59 §3).

## Scope

- Add `POST /viva-assignments/:assignmentId/retakes` for the assignment's teacher only. Body: participant ids
  (1–200), closing time, optional note (≤ 500 characters). Validate with zod like the other routes.
- Grant per spec 59 §3. Respond with the granted participants and their closing time, and the skipped ones with a
  reason (`in_interview` or `not_in_assignment`).
- Write an audit-log entry per call (who, how many, closing time), reusing the existing audit pattern.
- Remove the "new slot" route, controller method and service code. Delete the slot allocator if nothing else
  imports it.
- This spec may edit these existing files and their unit tests: `server/src/viva/results/teacherActions.ts`,
  `server/src/controllers/attemptReport.controller.ts`, `server/src/routes/attemptReport.route.ts`,
  `server/src/viva/schedule/slots.ts`.

## Explicit non-scope

- How retakes show in the class view and student page → specs 62 and 63.
- The retake panel UI → spec 70.

## Steps

1. Read the reused files and spec 59 §3.
2. Write failing unit tests for each scope bullet, then implement until they pass.
3. Run the whole server unit suite, typecheck and build; record results in the Log.

## Done when

- [x] A teacher gives retakes to 3 students: each gets one open retake grant to the chosen time. [unit]
- [x] A second call for the same student updates the closing time of the unused retake instead of adding one. [unit]
- [x] A student in an interview is skipped with `in_interview`; an id from another assignment with `not_in_assignment`. [unit]
- [x] Non-teachers get 403; a past or > 60-day closing time and a note over 500 characters get 400. [unit]
- [x] The "new slot" route no longer exists. [unit]
- [x] `cd server && npm test && npm run typecheck && npm run build` pass. [static]

## Log

- **2026-12-12** — Added `POST /api/viva-assignments/:assignmentId/retakes` through the existing report router
  and classroom owner guard. The body takes `participantIds`, ISO `closesAt` and an optional `note`. The response
  returns `granted[{participantId, closesAt}]` and `skipped[{participantId, reason}]`. Grants open immediately
  and carry one attempt. The service reuses available retakes using `remainingGrantAttempts`. Grant writes and
  one `VIVA_RETAKES_GRANTED` audit entry commit in a serializable transaction, including an audit for a valid
  all-skipped request. Removed the new-slot endpoint and its dedicated `nextFreeSlot` allocator. Updated the
  report, scheduler and production route tests for the retired API.
- Repeated participant IDs are processed once. A valid reservation or finishing interview also counts as
  `in_interview`, consistent with the shared attempt policy, and the skip applies across assignments.
  Renewal keeps an existing note when the request omits one. For an unused future legacy retake, renewal
  moves its opening time to now and keeps its stored slot timestamp. `slots.ts` remains because the
  assignment controller still imports its legacy capacity error. The request schema lives with the retake
  service because the shared DTO file is outside this spec's scope.
- The current student list, join and socket activation still require a slot timestamp. Spec 63 owns support
  for the new open-window grants. The existing client new-slot call is replaced in spec 64.
- All 24 focused server tests passed, including 11 new retake tests. All 500 server unit tests passed with
  zero failures or skips. Server typecheck and build passed. This is a server-only change with no tagged
  acceptance checks to defer. GitHub issue and PR steps were skipped because the repository has no remote.
