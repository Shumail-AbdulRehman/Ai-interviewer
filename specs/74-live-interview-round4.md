# Spec 74 — Live interview screen

**Status:** Done
**Depends on:** 66
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/tests/liveInterviewRound4.test.tsx`, `specs/inventory/74-live-interview-round4.md`
**Reuses:** `client/src/pages/student/LiveInterview.tsx`, `client/src/components/viva/ExaminerOrb.tsx`, `client/src/lib/liveViewModel.ts`, `client/src/components/viva/ui/`, `design/v3/live.html`, `specs/DESIGN-SYSTEM.md`

## Goal

Make the conversation calm and legible: who is talking, the question, what you said (`design/v3/live.html`).

## Scope

- Top bar: brand, assignment title, topic progress bars (label hidden under 860px), Leave.
- Stage: examiner voice mark (speaking / listening / thinking per the design system) with who + state text in an
  `aria-live` region; the question in display type, re-entering on each new question; the answer area whose rule
  turns forest on the student's turn, with the live caption.
- Bottom bar: Repeat question, I need a moment, "About N minutes left" only near the end, Done answering
  (primary). Under 860px Done answering is full width and first.
- Keep every behaviour from specs 54 and 55 (controls, captions, cue); restyle only.
- This spec may edit these existing files and their unit tests: `client/src/pages/student/LiveInterview.tsx`,
  `client/src/components/viva/ExaminerOrb.tsx`.

## Explicit non-scope

- Turn-taking logic → specs 53–55 (unchanged).

## Steps

1. Read the cited v3 screen, DESIGN-SYSTEM.md and the reused files.
2. Write failing unit tests for the scope bullets, then implement until they pass. Rebuild from the prototype with
   the app's components and tokens; never paste prototype HTML, CSS or script.
3. Run the whole client unit suite, `tsc -b`, lint and build; record results in the Log.

## Done when

- [x] The voice mark and state text follow speaking, listening and thinking. [unit]
- [x] The time-left line only appears in the final-minute state. [unit]
- [x] `cd client && npm test && npx tsc -b && npm run lint && npm run build` pass (lint: 0 errors). [static]

## Log

- **2026-12-13** — Rebuilt the Live interview with the Viva header, accessible topic bars, speaking bars,
  listening ring, thinking dots, polite speaker announcements, question entrance keyed to the question ID,
  bilingual answer caption, and responsive footer. The footer displays “About 1 minute left” within the
  existing closing-notice window, and the existing hook supplies the controls and their availability.
- The mobile header keeps the assignment title on a second row to honor the scope's title requirement. The
  prototype hides it at that width. The wordmark is static during the session so leaving still goes through
  confirmation. The answer area retains the accessible microphone meter from the app. The speaker copy
  uses existing action captions when present and uses “One moment” while awaiting audio or processing
  a request without an answer.
- Six new render cases failed against the old layout. All 18 focused tests and all 171 client unit tests
  passed with zero skips. Client typecheck, typecheck of both focused test files, lint, and build passed.
  Lint reported zero errors and 17 existing warnings. The build reported its existing large-chunk advisory.
- In `client/e2e/student-interview.spec.ts`, changed the listening-state assertion from the old 3px
  box-shadow ring to the visible 1px forest top rule. The existing listening flag, streamed question,
  caption, submission, and playback checks still passed. The full mocked browser suite passed 38 tests
  with the existing spec 35 fixme skipped. Playwright refreshed only the desktop and mobile Live snapshots
  in a temporary copy, and the full suite passed there again with snapshot updates disabled.
- No requirements-tagged checks to defer. GitHub issue and PR steps were skipped because the repository has
  no remote.
