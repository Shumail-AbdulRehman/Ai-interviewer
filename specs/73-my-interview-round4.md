# Spec 73 — Student: my interview

**Status:** Done
**Depends on:** 64, 66
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/tests/myInterviewRound4.test.tsx`, `specs/inventory/73-my-interview-round4.md`
**Reuses:** `client/src/pages/student/MyInterview.tsx`, `client/src/components/viva/SetupCheck.tsx`, `client/src/components/viva/ui/`, `design/v3/my-interview.html`, `design/v3/states.html`, `specs/DESIGN-SYSTEM.md`

## Goal

A student sees that it is open, how long they have, and starts when ready (`design/v3/my-interview.html`).

## Scope

- Window band between rules: "Open now", "Take it any time before …", length and one attempt; "Time left" in
  days, then hours, then minutes in the last hour.
- "What it's like" three columns split by rules (English questions, answer in any mix; follow-ups are normal;
  say "give me a moment" or "repeat that").
- Setup check rows (microphone with level meter, sound, quiet place) restyled; "Start interview" primary button.
- States: preparing, closed (deadline passed, teacher may give a retake), retake open (forest notice with its
  closing time and "Start retake"), in progress (resume), done.
- This spec may edit these existing files and their unit tests: `client/src/pages/student/MyInterview.tsx`,
  `client/src/components/viva/SetupCheck.tsx`.

## Explicit non-scope

- Joining rules → spec 63.

## Steps

1. Read the cited v3 screen, DESIGN-SYSTEM.md and the reused files.
2. Write failing unit tests for the scope bullets, then implement until they pass. Rebuild from the prototype with
   the app's components and tokens; never paste prototype HTML, CSS or script.
3. Run the whole client unit suite, `tsc -b`, lint and build; record results in the Log.

## Done when

- [x] Each window state of spec 63 renders its copy and the right action. [unit]
- [x] Time left switches between days, hours and minutes at the right thresholds. [unit]
- [x] `cd client && npm test && npx tsc -b && npm run lint && npm run build` pass (lint: 0 errors). [static]

## Log

- **2026-12-13** — Rebuilt My interviews with the open-window band, local deadline, countdown, conversation guidance,
  and the shared setup checklist. All six API states have their own copy and action. The list keeps other assignments
  visible, refreshes at the known cutoff, and polls for newly available retakes. Legacy slots retain their opening
  countdown and slot time. Active attempts retain their separate exclusive resume deadline.
- The browser-local date formatter is shared with legacy slots. The countdown uses whole days and hours, then whole
  minutes with a minimum of one minute before closing. Cards without a duration estimate use the current 2-to-10-minute
  range. A grant that the API reports closed before its deadline gets a generic closed notice so it does not claim the
  student missed the deadline. Follow-up guidance uses neutral wording about why the examiner asks another question.
- The prototype shows partially completed setup. The app starts with three pending checks and updates the count after
  microphone access, sound confirmation, and quiet-place confirmation. Start interview takes the student to the
  existing live setup route. Completed checks carry forward in route state, and the final start still uses the live
  session's existing microphone and ticket flow. Direct visits retain the live route's microphone gate.
- Loaded the owned JSX cases through the existing `myInterviewModel.test.ts` entry because the npm test glob only
  includes `.test.ts`. The nine new cases failed before implementation. All 19 focused tests and all 165 client
  unit tests passed with zero skips. Client typecheck, lint, and build passed. Lint had zero errors and 17 existing
  warnings. The build reported its existing large-chunk advisory.
- Updated the legacy slot browser test's disabled button and enabled link assertions from “Join interview” to
  “Start interview”. Replaced the combined “Open now, closes at” assertion with checks for the “Open now” heading,
  “Join by” text, and the exact closing timestamp. Kept the list refresh, navigation and no-early-join checks. Added
  assertions for the microphone meter, checklist progress, and the completed checks carrying into the live setup.
- The full mocked Playwright suite passed 38 checks with one existing spec 35 skip. The runner refreshed two My interview
  baselines in a temporary copy. Both sizes passed a repeat run there with snapshot updates disabled. No repository
  screenshot files were edited. No requirements-tagged checks to defer. GitHub issue and PR steps were skipped because
  the repository has no remote.
