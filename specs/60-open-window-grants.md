# Spec 60 — Open-window access grants

**Status:** Done
**Depends on:** 59
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/viva/schedule/openWindowGrants.ts`, `server/tests/openWindowGrants.test.ts`, `specs/inventory/60-open-window-grants.md`
**Reuses:** `server/src/viva/schedule/scheduleStudents.ts`, `server/src/viva/schedule/reconcileStudentSlots.ts`, `server/src/viva/assignments/createAssignment.ts`, `server/src/viva/contracts/dto.ts`, `server/src/viva/jobs/prepareAssignment.ts`, `server/prisma/schema.prisma`

## Goal

New assignments open to every student until the deadline instead of handing out time slots (spec 59 §2).

## Scope

- Create assignments from a title, the PDF and a deadline only. Daily-hour fields sent by an older client are
  ignored, not rejected. The deadline must be in the future.
- When preparation finishes, give every participant one `ORIGINAL` grant per spec 59 §2 instead of allocating
  slots. Late joiners get the same grant from the moment they are added, until the deadline.
- Never create a second `ORIGINAL` grant for a participant; repeated runs are no-ops.
- Leave existing slot grants untouched. Keep the slot allocator only for code spec 61 removes.
- This spec may edit these existing files and their unit tests: `server/src/viva/schedule/scheduleStudents.ts`,
  `server/src/viva/schedule/scheduleStudents.default.ts`, `server/src/viva/schedule/reconcileStudentSlots.ts`,
  `server/src/viva/schedule/reconcileStudentSlots.default.ts`, `server/src/viva/assignments/createAssignment.ts`,
  `server/src/viva/contracts/dto.ts`, `server/src/viva/jobs/prepareAssignment.ts`.

## Explicit non-scope

- Retakes and removing "new slot" → spec 61.
- What teachers and students see → specs 62 and 63.

## Steps

1. Read the reused files and spec 59; confirm how grants are created today.
2. Write failing unit tests for each scope bullet, then implement until they pass.
3. Run the whole server unit suite, typecheck and build; record results in the Log.

## Done when

- [x] Creating an assignment with only a title and a future deadline succeeds; a past deadline is rejected; daily-hour fields are ignored. [unit]
- [x] Publishing gives each participant exactly one open grant to the deadline with no slot time; re-running adds nothing. [unit]
- [x] A student added after publishing gets an open grant to the deadline. [unit]
- [x] Existing slot grants are unchanged by the new code paths. [unit]
- [x] `cd server && npm test && npm run typecheck && npm run build` pass. [static]

## Log

- **2026-12-12** — Added deadline-based creation and all-active-student enrollment. The preparation job
  now publishes and provisions single-attempt `ORIGINAL` grants in one serializable transaction. The approval
  and worker reconciliation paths reuse that transaction to enroll late students and grant access through the
  exact deadline. Existing original grants, including revoked originals, prevent another original from being
  issued. Existing slot and retake rows retain their stored values.
- Used `Assignment.dueAt` for the exact instant and kept the date-only Viva identifiers and the create
  response shape for current readers. For a date-only request from the older client, `interviewTo` resolves
  to the following UTC midnight, matching the stored cutoff of older assignments. Legacy first-day, daily-hour,
  and student-selection fields are ignored. An elapsed deadline returns the existing HTTP 409
  `ASSIGNMENT_CHANGED` response with a deadline-specific message, since the controller is outside scope.
- Kept the persisted `SCHEDULE` checkpoint for preparation status and retry compatibility. Its successor,
  `PUBLISH`, now commits publication and grants together. If preparation reaches publication at or after the
  deadline, the assignment publishes closed to new starts and no expired grant is created. Older assignments
  keep their selected rosters and existing slots. New grants on those assignments use the stored deadline.
  The old new-slot route and the create controller's legacy capacity error mapping still reference the slot
  module. Route removal belongs to spec 61. Teacher and student read paths still follow their current contracts
  until specs 62 and 63.
- Verification passed with 59 focused tests and all 494 server unit tests. Both runs had zero failures or skips.
  Server typecheck and build passed. No client files were in scope. This spec lists no deferred acceptance items.
  GitHub issue and PR steps were skipped because the repository has no remote.
- **2026-12-12** — Reverified deadline-based creation, atomic grant publication, late enrollment, and existing slot preservation.
  All 59 focused tests and all 494 server unit tests passed with zero skips. Server typecheck and build passed.
  Client typecheck and build passed, and lint exited successfully with 17 warnings. The client unit gate remains
  blocked with 114 passed and two failed in `client/tests/designTokens.test.ts`. Spec 59 advanced
  `specs/DESIGN-SYSTEM.md` to round 4, while `client/src/lib/designTokens.ts` and `client/src/index.css` still
  define round 3. For example, `--canvas` is `#f4f5f7` and the approved value is `#edf1ec`. The fix is the
  client token migration scoped to spec 65. This retry changed only the verification records. No tagged checks were deferred.
- **2026-12-12** — Rechecked every acceptance item for the existing open-window implementation. All 59 focused
  server tests and all 494 server unit tests passed with zero skips. Server typecheck and build passed. Client
  typecheck and build passed, and lint reported 17 warnings and zero errors. The independent client suite again
  reported 114 passes and two failures in `client/tests/designTokens.test.ts`. Both compare the round-4 contract
  with round-3 definitions in `client/src/lib/designTokens.ts` and `client/src/index.css`. Spec 65 owns those
  changes. Spec 60 remains Blocked on the independent gate. This retry updated the verification records only.
  There are no `[requires: …]` items. Issue and PR steps were skipped because the repository has no remote.
- **2026-12-12** — Reverified deadline validation and legacy request compatibility, atomic and idempotent
  publication, late enrollment, and preservation of existing slot grants. All 59 focused and all 494 server unit
  tests passed with zero failures or skips. Server typecheck and build passed. The spec 65 token migration cleared
  the previous client blocker. All 119 client unit tests passed with zero failures or skips, client typecheck and
  build passed, and client lint exited with zero errors and 17 existing warnings. The client build reported its
  existing bundle-size warning. This pass updated the spec, progress, and inventory records. The compatibility
  decisions above still apply. There were no new deviations or tagged deferrals. GitHub issue and PR steps were
  skipped because the repository has no remote.
