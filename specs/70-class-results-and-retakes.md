# Spec 70 — Class results and retakes

**Status:** Done
**Depends on:** 64, 66
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/src/components/viva/RetakePanel.tsx`, `client/src/lib/classSummary.ts`, `client/tests/classSummary.test.ts`, `client/tests/classResultsRound4.test.tsx`, `specs/inventory/70-class-results-and-retakes.md`
**Reuses:** `client/src/pages/teacher/AssignmentClass.tsx`, `client/src/components/viva/ui/`, `design/v3/results.html`, `design/v3/states.html`, `specs/DESIGN-SYSTEM.md`

## Goal

The class view tells the teacher what to re-teach and lets them give retakes in two clicks (`design/v3/results.html`).

## Scope

- Page head: back to Home; actions Topics, Export marks, "Review N flagged marks"; meta "Open until …" or "Closed …".
- Summary sentence ("Where the class stands") built by a pure function from the class view: which topics most of
  the class understood, and the weakest topic with its most common mistake. Fallbacks for no marks yet and an
  evenly strong class.
- Metric strip: Interviewed (of N), Interviewing now (live marker), Median, Scored below 5, Marks to check.
- "What to re-teach" unit charts per topic with counts and the common mistake; Scores histogram with average
  length and not-taken count, split by a rule.
- Students table: select box, student, Taken, status tag, topic marks, score; search; filters All / Marked /
  To check / Not taken. Selecting rows shows the bulk bar; "Give retake" opens the retake panel (closing date +
  time, optional note, "Give retake to N"); results show granted and skipped students.
- After the deadline: clay notice "Closed on … N students didn't take it" with "Select these N".
- This spec may edit these existing files and their unit tests: `client/src/pages/teacher/AssignmentClass.tsx`.

## Explicit non-scope

- Server retake rules → spec 61.

## Steps

1. Read the cited v3 screen, DESIGN-SYSTEM.md and the reused files.
2. Write failing unit tests for the scope bullets, then implement until they pass. Rebuild from the prototype with
   the app's components and tokens; never paste prototype HTML, CSS or script.
3. Run the whole client unit suite, `tsc -b`, lint and build; record results in the Log.

## Done when

- [x] The summary sentence names the weakest topic and its mistake, and has both fallbacks. [unit]
- [x] Selecting two not-taken students and submitting the panel calls the retake API with their ids and closing time. [unit]
- [x] Skipped students from the API response are listed with their reason. [unit]
- [x] Every status of spec 59 §5 renders its tag; the Not taken filter shows not_taken and missed_deadline rows. [unit]
- [x] `cd client && npm test && npx tsc -b && npm run lint && npm run build` pass (lint: 0 errors). [static]

## Log

- **2026-12-13** — Rebuilt Class Results with deadline feedback, a pure topic summary, a metric strip, unit
  charts, a score histogram, a searchable and filterable roster, and a token-styled retake panel. Export
  marks downloads the entire roster from the class response with effective scores and spreadsheet-safe text.
  The Not taken link from Home includes open and missed rows. The closed-deadline action selects the missed
  rows. Retakes use the existing bulk endpoint and refresh the cached class, home, and student interview
  views. The form starts with an empty date and 23:59, interprets the deadline in browser-local time as the
  creation form does, and enforces the endpoint's 200-student request limit. Feedback names granted and skipped
  students and gives the skip reasons.
- Review flagged marks opens the To check filter so the teacher can choose a report, preserving the previous
  review workflow. The score order remains the roster default, and the Scored below 5 metric preserves the
  earlier filter action outside the four round-4 filters. The class response supplies a topic count for the
  header link. The PDF filename is available on the Topics page. The Taken and Topics columns hide below
  1100px so the roster fits with the sidebar. Class Results restores the shared metric strip's cell rules
  and padding with scoped utilities because the production reset wins over those shared declarations.
- In `client/e2e/teacher-results.spec.ts`, re-enabled the Home retake destination test with the same selected
  filter and row assertions. Updated the topic region locator to “What to re-teach” with the same topic
  order, chart counts, low-score filter and report-navigation assertions. In `client/e2e/fixtures/screens.ts`,
  the class accessibility and screenshot checks now wait for “What to re-teach.” In `client/e2e/visual.spec.ts`,
  the computed title size check now verifies the approved 46px desktop and 34px mobile sizes.
- The focused test entry failed before implementation with the model missing. The final focused run passed
  12 tests and the full client suite passed all 148, with zero skips. Client typecheck passed, including a
  separate typecheck of the two owned tests. Lint passed with zero errors and 17 existing warnings. The client
  production build passed with the existing Vite chunk-size advisory.
- Playwright passed 38 repository checks and three additional mocked checks in a temporary copy, with the
  existing spec 35 skip. The three additional checks covered two retake grants and CSV download, a skipped
  student with the reason, and responsive overflow and metric rules from 320px to 1440px. Playwright refreshed
  both Class Results snapshots in that copy. All 11 visual checks then passed with snapshot updates disabled.
  The runner handles the workspace baseline refresh. There were no requirements-tagged checks to defer. GitHub
  issue and PR steps were skipped because the repository has no remote.
