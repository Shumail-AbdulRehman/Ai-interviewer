# Spec 69 — New assignment and preparing

**Status:** Done
**Depends on:** 64, 66
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/tests/newAssignmentRound4.test.tsx`, `specs/inventory/69-new-assignment-round4.md`
**Reuses:** `client/src/pages/teacher/NewAssignment.tsx`, `client/src/pages/teacher/PrepareProgress.tsx`, `client/src/components/viva/ui/`, `design/v3/create.html`, `design/v3/states.html`, `specs/DESIGN-SYSTEM.md`

## Goal

Make creating an assignment "upload and set a deadline" and nothing else (`design/v3/create.html`).

## Scope

- Two columns split by a rule: the form (title, PDF drop zone with replace, "Students can take it until" date +
  time defaulting to 23:59, students line, the forest estimate panel, Create / Cancel) and "What happens next"
  numbered steps.
- No start date and no daily hours anywhere. Deadline in the past shows an inline error.
- Preparing view: notice with spinner and checklist (read the PDF, found N topics, writing questions and recording
  the examiner's voice, open it to N students), plus the unreadable-PDF clay notice with "Upload another".
- This spec may edit these existing files and their unit tests: `client/src/pages/teacher/NewAssignment.tsx`,
  `client/src/pages/teacher/PrepareProgress.tsx`.

## Explicit non-scope

- Server rules → spec 60.

## Steps

1. Read the cited v3 screen, DESIGN-SYSTEM.md and the reused files.
2. Write failing unit tests for the scope bullets, then implement until they pass. Rebuild from the prototype with
   the app's components and tokens; never paste prototype HTML, CSS or script.
3. Run the whole client unit suite, `tsc -b`, lint and build; record results in the Log.

## Done when

- [x] Submitting sends title, PDF and deadline only; a past deadline blocks submit with a message. [unit]
- [x] The preparing checklist marks each step done, current or waiting from the prepare status. [unit]
- [x] `cd client && npm test && npx tsc -b && npm run lint && npm run build` pass (lint: 0 errors). [static]

## Log

- **2026-12-13** — Rebuilt the course-scoped creation and preparation screens using the round-4 tokens and shared
  components. The form has a PDF drop zone and replacement picker, a date and time defaulting to 23:59, the
  approved student count, the estimate, and the numbered overview. It uses spec 64's create, multipart upload
  and prepare requests with the same draft on an upload retry. Both initial upload rejection and an unreadable
  PDF reported by preparation show a clay notice with Upload another. A replacement on the preparation page
  uploads to the same assignment and restarts preparation. The checklist uses the existing status model and
  combines access preparation and publication into the fourth row. That row stays current through both stages
  and completes on READY.

  The prototype's roster Change link is omitted because the current contract enrolls all approved students.
  The course switcher still determines which course the form uses. The next-steps copy keeps spec 57's supported
  2–10 minute range alongside the prototype's approximate six-minute estimate. Date and time are interpreted in
  the browser's local time zone, as in spec 64. The prepare response supplies a topic-count label and student
  count. Assignment title, PDF name and page count come from navigation or replacement upload when available,
  with generic labels on direct visits where the API provides none of those fields. The existing model remains
  the source of validation and step ordering. The split-input adapter lives in the owned page, with a scoped
  Fast Refresh lint exception for its unit-test export. Added the Node `client/tests/newAssignmentRound4.test.ts`
  entry under the guide's test-file exception to run the owned JSX cases via the existing Vite pattern.

  Browser assertion updates in `teacher-create.spec.ts`: fill the date and time independently, check the 23:59
  default, use Create and schedule in the three submit flows, and locate the exact deadline error via the date
  control. The progress test checks the audio, access preparation and publication labels in their separate
  polls and the four completed rows, including the same PDF page count, topic count and enrollment count.
  The old audio-clip and slot counts were fixture-only. The publication and retry assertions use the new
  student-access notice. The scanned-PDF check now verifies the named clay alert, the accessible error on
  Upload another and the single-file picker. Request body, multipart field, sequence, poll-count and
  navigation checks remain in place. The screen-opening fixture waits for the new published notice, and
  the workspace mock returns the existing API fields for course, student count and found topics.

  All five focused cases failed before implementation and passed afterward. All 136 client unit tests passed
  with zero skips. Client typecheck, a separate typecheck of the modified tests, lint and production build
  passed. Lint reported zero errors and 17 existing warnings. Vite reported the existing chunk-size advisory.
  The full Playwright suite passed 37 checks with two existing fixmes (spec 35 topic progress and spec 70
  retake filter). Three supplemental fixture-only browser checks verified the desktop and mobile layout and
  past-deadline blocking at 1440px and 390px, and recovery on the same assignment after a worker PDF failure.
  No screenshot baselines needed refresh. No requirements-tagged checks to defer. GitHub issue and PR steps
  were skipped because the repository has no remote.
