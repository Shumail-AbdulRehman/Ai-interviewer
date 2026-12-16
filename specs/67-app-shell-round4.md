# Spec 67 — App shell and sidebar

**Status:** Done
**Depends on:** 64, 66
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/tests/appShellRound4.test.tsx`, `specs/inventory/67-app-shell-round4.md`
**Reuses:** `client/src/layouts/AppShell.tsx`, `client/src/components/viva/ui/`, `design/v3/shell.js`, `design/v3/home.html`, `specs/DESIGN-SYSTEM.md`

## Goal

Rebuild the shell exactly as [Layout conventions](DESIGN-SYSTEM.md#layout-conventions) describe, with the
assignment list as the teacher's main way around.

## Scope

- Teacher sidebar: brand, course switcher, Home (attention count), Students, New assignment, then assignments
  grouped Open / Finished, each with title, taken/total, one status line ("Open until 17 Dec · 2 now",
  "Preparing", "Median 7.0") and a progress tick. Selected item raised.
- Student sidebar: brand, My interviews, Courses, user.
- Under 860px: top bar with brand and Home / Students only.
- Rebuild from the prototype with the app's components; do not paste prototype code.
- This spec may edit these existing files and their unit tests: `client/src/layouts/AppShell.tsx`.

## Explicit non-scope

- Auth layout → spec 75.

## Steps

1. Read the reused files.
2. Write failing render tests for the grouping, status lines and selected item, then implement until they pass.
3. Run the whole client unit suite, `tsc -b`, lint and build; record results in the Log.

## Done when

- [x] Open and finished assignments are grouped with the right status line and tick proportions. [unit]
- [x] The current assignment item is marked `aria-current`. [unit]
- [x] `cd client && npm test && npx tsc -b && npm run lint && npm run build` pass (lint: 0 errors). [static]

## Log

- **2026-12-13** — Rebuilt the authenticated shell with a sticky 292 px desktop sidebar, course selection, Home
  attention, and Open and Finished assignment groups. The teacher-home query supplies taken and missed counts for
  the shared progress tick. Canonical links preserve the course, and results, topics, preparation and reports
  mark the parent assignment current. Direct URLs without course context reuse the corresponding page queries.
  Preparing and failed assignments link to preparation, and deadline labels use the viewer's local date.

  The router has no student Courses page, so Courses opens a list of memberships from the existing classroom
  query. The compact student bar keeps its own links, as in the prototype. Compact sign-out moves to a footer
  so the teacher top bar contains only the brand, Home and Students. The old classroom-detail fallback has
  no Viva progress fields and can include non-Viva assignments. A failed teacher-home read now offers Retry,
  and any cached Viva rows remain visible. Existing page-specific widths remain the responsibility of the
  screen specs.

  Added `client/tests/appShellRound4.test.ts` as the Vite entry for the owned JSX tests because the unit command
  loads only `.test.ts` files. All four render tests failed before implementation and passed afterward. All 128
  client unit tests passed with zero skips. Client typecheck, a separate test typecheck, lint and production
  build passed. Lint had zero errors and 17 existing warnings. Vite reported its existing chunk-size advisory.
  The compiled stylesheet contains the 860 px breakpoint, 292 px grid column, current-item styles and 4 px tick.
  Browser baselines belong to spec 76. No requirements-tagged checks to defer. GitHub issue and PR steps were
  skipped because the repository has no remote.

- **2026-12-13** — Fixed the browser regression where the desktop sidebar and Home both exposed a link named
  “New assignment.” The sidebar now uses the visible and accessible label “Create assignment,” a copy
  deviation from the prototype and Scope. Both links still open the same course-scoped form. The existing
  deadline-error browser test now reaches the form and verifies the server error beside Deadline.

  The expanded navigation render test reproduced the old label before the fix. All four focused render tests
  and all 128 client unit tests passed with zero skips. Client typecheck, lint and production build passed.
  Lint reported zero errors and 17 existing warnings. The build reported the existing chunk-size advisory.
  The full Playwright gate passed 37 checks with one existing fixme for live topic progress. Snapshot updates
  ran in a temporary copy because spec 76 owns the repository baselines. All 11 visual checks then passed
  there with updates disabled. The spec validator reported zero errors. No requirements-tagged checks to
  defer. GitHub issue and PR steps were skipped because the repository has no remote.
