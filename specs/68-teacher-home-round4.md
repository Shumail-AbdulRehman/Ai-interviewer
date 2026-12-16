# Spec 68 — Teacher home

**Status:** Done
**Depends on:** 64, 66
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/tests/teacherHomeRound4.test.tsx`, `specs/inventory/68-teacher-home-round4.md`
**Reuses:** `client/src/pages/teacher/Home.tsx`, `client/src/components/viva/ui/`, `design/v3/home.html`, `specs/DESIGN-SYSTEM.md`

## Goal

Open the teacher's day with what needs them, then every assignment at a glance (`design/v3/home.html`).

## Scope

- Greeting title with the date, course and counts as the meta row; "New assignment" as the page action.
- "Needs you" attention list (clay / ochre / forest dots) with one action each, including "didn't take it before
  the deadline" → class view filtered to Not taken.
- Assignments table: title + topic count, open-until or closed date, progress bar with "N of M taken", class
  median, status tag (Open, Preparing, Finished).
- Loading, empty ("No assignments yet" with the action) and error states per `design/v3/states.html`.
- This spec may edit these existing files and their unit tests: `client/src/pages/teacher/Home.tsx`.

## Explicit non-scope

- Sidebar → spec 67.

## Steps

1. Read the cited v3 screen, DESIGN-SYSTEM.md and the reused files.
2. Write failing unit tests for the scope bullets, then implement until they pass. Rebuild from the prototype with
   the app's components and tokens; never paste prototype HTML, CSS or script.
3. Run the whole client unit suite, `tsc -b`, lint and build; record results in the Log.

## Done when

- [x] Attention items render with the right dot, text and action target for each kind. [unit]
- [x] Each assignment row shows the deadline text, progress and status for open, preparing and finished. [unit]
- [x] `cd client && npm test && npx tsc -b && npm run lint && npm run build` pass (lint: 0 errors). [static]

## Log

- **2026-12-13** — Rebuilt the teacher Home with a greeting from the signed-in profile, a date and counts in
  the meta row, the course-scoped creation action, ruled attention rows, and a responsive assignments table.
  Home uses the classroom time zone for the greeting and deadlines when available, the browser time zone
  otherwise, and the assignment count from the selected course's Viva response. Preparing and failed
  assignment titles open preparation, and ready attention opens Topics. Review and marking retry retain
  the existing attempt selection and query invalidation logic. Assignment status markers use Home's
  assignment states because the shared StatusTag requires student states. The shared ProgressSegments
  supplies the bar, with Home rendering the accessible taken count. The mobile table keeps deadline and
  progress visible in stacked rows. Loading, empty, and error states use shared components.
- Home's missed-deadline action sends `filter=not_taken` and preserves `classroomId`. The current
  `AssignmentClass.tsx` always initializes its local filter to All and its view model only offers Missed
  for deadline misses. The receiving page and the Not taken filter are in spec 70's scope. The render
  test verifies the URL emitted by Home. The first acceptance item remains unchecked because teachers
  currently land on the unfiltered class view.
- Added `client/tests/teacherHomeRound4.test.ts` as the entry for the owned TSX render test under the
  existing Node test glob. All 3 new cases failed against the old Home and passed after implementation.
  The final focused run passed 10 tests (3 render and 7 existing model tests), and the full client suite
  passed 131 tests with zero failures or skips. Client typecheck, lint, and build passed. Lint reported
  zero errors and 17 existing warnings. Vite reported its existing chunk-size advisory.
- The browser suite was outside this spec's verification scope. The existing Home workflow and screenshot
  locators still use the previous heading and attention labels. Their updates belong to spec 76. There are
  no requirements-tagged checks to defer. GitHub issue and PR steps were skipped because there is no remote.
- **2026-12-13** — Reverified the existing Home implementation on retry. All 10 focused tests and 131 client
  unit tests passed with zero failures or skips. Client typecheck, lint, and build passed. Lint reported
  zero errors and 17 existing warnings. Vite reported its existing chunk-size advisory.
- A direct Chromium check found zero serious or critical axe violations at 1440px and 390px. The greeting
  rendered at the design system's 46px and 34px sizes. Clicking Give retake reached
  `/teacher/assignments/a1?classroomId=c1&filter=not_taken`. Class results selected All and showed four
  students, including the two who had taken the interview. Applying the filter requires changes to
  class results and its filter model under spec 70. The attention acceptance item remains unchecked.
- The full Playwright rerun with snapshot writes disabled passed 32 checks, skipped one, and failed five.
  The Home accessibility check, both Home visual baselines, and the spec 36 title check timed out waiting
  for “All assignments”. The missed-deadline workflow timed out waiting for an “Assignments” level-one
  heading before testing the action. Round 4 uses a greeting as the level-one heading and “Assignments”
  as the section heading. Updating the workflow, moving the 26px check to a page still using that title
  style, and refreshing the Home baselines belong to spec 76. Application code, tests, and snapshots
  were preserved on this retry. No new implementation deviations or requirements-tagged deferrals.
- **2026-12-13** — Reduced the assignment table's horizontal cell padding from 860px to under 960px so
  the table fits when the sidebar appears. This adjusts the design system's standard table spacing at
  that width. At 860px, Chromium measured a 37px overrun into the right gutter before the change. The
  table fit the content area at all eight checked widths from 390px to 1440px after the change.
  Direct axe scans at 390px and 1440px found zero serious or critical violations. All 10 focused tests
  and 131 client unit tests passed with no failures or skips. Typecheck, lint, and build passed. Lint
  reported zero errors and 17 existing warnings, and Vite reported its existing chunk-size advisory.
- Playwright with snapshot updates disabled passed 32 tests, skipped one, and reproduced all five
  failures. Four checks timed out on the obsolete “All assignments” locator. The missed-deadline
  workflow stopped at the obsolete “Assignments” level-one heading. Its action was checked directly
  in Chromium and reached `/teacher/assignments/a1?classroomId=c1&filter=not_taken`. Class results still
  selected All and displayed four students. The class filter belongs to spec 70, and the browser
  assertions and Home baselines belong to spec 76. Both fixes require files outside spec 68's scope,
  so the first acceptance item and Blocked status remain. There are no requirements-tagged checks to
  defer. GitHub issue and PR steps were skipped because the repository has no remote.
- 2026-12-13 (planner): Blockers resolved by new runner rules. Update the outdated Home heading assertions in client/e2e/
  to the approved copy. The Class Results "Not taken" filter is spec 70's job: mark that browser check test.fixme with
  "re-enable in spec 70". Then re-run the gates and set **Status:** Done if they pass.
- **2026-12-13** — Completed the browser handoff for the existing round-4 Home. The shared screen fixture
  waits for “Needs you” in place of “All assignments” for the axe scan and both visual baselines. The Home
  visual checks assert the greeting's 46px desktop and 34px mobile sizes. The spec 36 check still asserts
  26px using the assignment heading on Class Results, which still uses that title style.
- The missed-deadline workflow now checks the morning greeting, “Needs you”, “1 mark is worth a look”,
  and the “Give retake” link. It retains the missed count and both student names, checks the assignment
  title as a level-one heading after navigation, and requires the URL to preserve the classroom and
  send `filter=not_taken`. The Home unit test verifies the same link target. Deferred: needs spec 70
  to consume the filter. Only the browser check for the selected Not taken filter and its two expected
  student rows is marked `test.fixme` with “re-enable in spec 70”.
- All 10 focused tests (3 Home render tests and 7 model tests) and 131 client unit tests passed without
  skips. Typecheck, lint (0 errors, 17 existing warnings) and build passed. Vite reported the existing
  chunk-size advisory. The runner's Playwright snapshot command passed 37 tests with two skips (the
  existing spec 35 check and the spec 70 filter check). It refreshed both Home snapshots in a temporary
  client copy, where all 11 visual checks then passed with snapshot updates disabled. The runner owns
  the repository snapshot refresh. There were no new Home implementation deviations or
  requirements-tagged deferrals. GitHub issue and PR steps were skipped because there is no remote.
