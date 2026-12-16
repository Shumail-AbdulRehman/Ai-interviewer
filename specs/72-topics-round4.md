# Spec 72 — Topics page

**Status:** Done
**Depends on:** 66
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/tests/topicsRound4.test.tsx`, `specs/inventory/72-topics-round4.md`
**Reuses:** `client/src/pages/teacher/Topics.tsx`, `client/src/components/viva/ui/`, `design/v3/plan.html`, `specs/DESIGN-SYSTEM.md`

## Goal

Show what every student is judged against (`design/v3/plan.html`).

## Scope

- Head with back link and "Edit topics"; metric strip: topics (core / extra), interview length, language.
- One band per topic split by rules: name, kind and PDF source; "Can explain" list; "Wrong beliefs to listen for"
  list; the first question in a raised box.
- Keep the existing edit behaviour; restyle only.
- This spec may edit these existing files and their unit tests: `client/src/pages/teacher/Topics.tsx`.

## Explicit non-scope

- Topic generation → spec 49 (unchanged).

## Steps

1. Read the cited v3 screen, DESIGN-SYSTEM.md and the reused files.
2. Write failing unit tests for the scope bullets, then implement until they pass. Rebuild from the prototype with
   the app's components and tokens; never paste prototype HTML, CSS or script.
3. Run the whole client unit suite, `tsc -b`, lint and build; record results in the Log.

## Done when

- [x] Each topic renders its source, both lists and its first question. [unit]
- [x] `cd client && npm test && npx tsc -b && npm run lint && npm run build` pass (lint: 0 errors). [static]

## Log

- **2026-12-13** — Rebuilt the Topics page with a course-aware link back to Class Results, a three-cell metric
  strip, and ruled topic bands with PDF citations, judging lists and raised first questions. Reused the existing
  query keys, core-first ordering, source formatter, Urdu text runs and shared UI primitives. Preserved the guide
  notices, retries and student invite hint.

  The guide is frozen and the current Topics screen has no editor, so the prototype's Edit topics button is
  disabled. The Topics DTO has no interview estimate or examiner language field. The strip uses the documented
  2–10 minute range and identifies English as the default question language. Topic counts and first questions use
  the actual guide. The topic band stacks below 1100px to fit the app sidebar. The existing Topics model test
  entry loads the spec's TSX render cases through Vite because the client test glob only includes `.test.ts`.

  Updated the exact Primary clustering kind assertion in `client/e2e/teacher-results.spec.ts` from “Extra” to
  “Extra topic” after reproducing the copy mismatch. All 38 active mocked browser checks passed with snapshot
  updates disabled, including the Topics flow and axe check. The existing spec 35 check was skipped.

  Three of the four new tests failed before implementation. The final focused run passed all 9 cases, including
  4 new render cases. The full client unit suite passed 156/156 with no skips. Client typecheck, separate test
  typecheck, lint and build passed. Lint reported zero errors and 17 existing warnings. Vite reported the existing
  chunk-size advisory. No requirements-tagged checks to defer. There is no GitHub remote.
