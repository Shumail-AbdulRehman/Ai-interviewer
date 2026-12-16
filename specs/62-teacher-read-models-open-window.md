# Spec 62 — Teacher views for open windows and retakes

**Status:** Done
**Depends on:** 61
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/tests/classViewOpenWindow.test.ts`, `specs/inventory/62-teacher-read-models-open-window.md`
**Reuses:** `server/src/viva/results/classView.ts`, `server/src/viva/results/teacherHome.ts`, `server/src/viva/results/studentReport.ts`, `server/src/viva/contracts/dto.ts`

## Goal

Give the teacher screens everything the round-4 design shows: who has taken it, who hasn't, open retakes, and
the latest interview counting (spec 59 §4–§6).

## Scope

- Class view rows: the statuses of spec 59 §5, when the counted interview was taken, and a retake's closing time.
  Scores, verdicts, topic counts, the histogram and the median use the latest ready attempt per student.
- Class view header: the deadline, whether it has passed, and counts for taken, in interview, not taken, below 5
  and to check.
- Each assignment summary (home list and sidebar) carries: participants, taken, not taken, median, deadline,
  open/finished state.
- Teacher home attention: replace the missed-slot kind with "didn't take it before the deadline" (spec 59 §6);
  keep the other kinds.
- Student report: list earlier attempts (when taken, score) under the counted one; reports by attempt id still work.
- Old slot-based assignments keep producing sensible rows (a missed slot reads as `missed_deadline` once closed).
- This spec may edit these existing files and their unit tests: `server/src/viva/results/classView.ts`,
  `server/src/viva/results/teacherHome.ts`, `server/src/viva/results/studentReport.ts`, `server/src/viva/contracts/dto.ts`.
- The student report history also requires the `reportSelect` projection in
  `server/src/viva/results/teacherActions.ts` and its route coverage in `server/tests/vivaTeacherActions.test.ts`.

## Explicit non-scope

- Student-side views and joining → spec 63.
- Client types → spec 64.

## Steps

1. Read the reused files and spec 59.
2. Write failing unit tests for each scope bullet, then implement until they pass.
3. Run the whole server unit suite, typecheck and build; record results in the Log.

## Done when

- [x] Every status in spec 59 §5 is produced by a fixture that matches it. [unit]
- [x] With two marked attempts, the class view and statistics use the later one and the report lists the earlier. [unit]
- [x] Header and summaries carry the deadline, passed flag and the counts listed above. [unit]
- [x] A closed assignment with two students who never took it yields one "didn't take it" attention item with their names. [unit]
- [x] `cd server && npm test && npm run typecheck && npm run build` pass. [static]

## Log

- **2026-12-13** — Updated teacher home and class reads to load attempts across grants and count the highest
  attempt number with a ready evaluation. Scores, overrides, verdicts, topic breakdowns, the histogram,
  median and average duration use that attempt. A later live, pending or failed retake can change the row status
  while the counted report remains available. `markingAttemptId` provides the target for a pending or failed mark.
- Added the eight class row statuses, the counted attempt's start time, retake cutoff, assignment deadline,
  passed flag and progress counts. Published open-window assignments finish at their original deadline even while
  a retake is open. Legacy rows respect their original slot cutoff and can show an available retake. The home
  missed-deadline item groups eligible names once the assignment deadline passes. Retained legacy date and count
  fields for the existing clients and kept the create endpoint on its current response contract. The new status
  labels and retry target require the client contract work in spec 64.
- The report projection lists earlier completed interviews in reverse attempt order with their start time and
  effective score. The attempt-ID endpoint still returns the requested report. The scope omits the production
  query in `server/src/viva/results/teacherActions.ts`, which selects neither `attemptNumber` nor sibling
  `participant.attempts`. A service probe confirmed the endpoint returns an empty history even when an earlier
  attempt exists. The combined class and report checkbox remains open until that query supplies the history.
- All 42 focused server tests passed, including 7 new tests, and all 507 server unit tests passed with zero
  failures or skips. Server typecheck and build passed. No `[requires: …]` checks were listed. GitHub issue and
  PR steps were skipped because the repository has no remote.
- **2026-12-13** — Resolved the conflict between the report history requirement and the file list by adding only
  the existing report query projection and its route test to Scope. The report query now selects the requested
  attempt number and sibling attempt metadata for the same participant. The existing report builder determines
  history and effective scores. The route regression reproduced the missing selection, then passed with two
  marked attempts. It verifies the earlier teacher override in the retake history and direct access to the
  original report by ID. The class regression verifies that the later ready attempt counts in the statistics.
- All 47 focused tests and 508 server unit tests passed with zero failures or skips. Server typecheck and build
  passed. The spec validator reported zero errors. Spec 64 still owns the client contract. There were no
  `[requires: …]` checks to defer. GitHub issue and PR steps were skipped because the repository has no remote.
