# Spec 71 — Student report

**Status:** Done
**Depends on:** 64, 66
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/tests/studentReportRound4.test.tsx`, `specs/inventory/71-student-report-round4.md`
**Reuses:** `client/src/pages/teacher/StudentReport.tsx`, `client/src/components/viva/ProbeTrail.tsx`, `client/src/components/viva/ui/`, `design/v3/report.html`, `specs/DESIGN-SYSTEM.md`

## Goal

Show one student's mark, where understanding broke, and the proof (`design/v3/report.html`).

## Scope

- Head: back to the assignment, Previous / Next student, avatar, name, roll, when taken, length, languages.
- Ochre "Worth a look" line with "Mark is fine" when flagged.
- Verdict band between rules: big score (clay below 5), "Marked by the examiner" or "Changed by you", verdict
  sentence, topic verdict labels, "Change mark" revealing the inline form (mark, reason, save / cancel, footnote).
- "Where understanding broke": per weak topic, a left column (name, verdict, finding) and the probe trail with
  the breaking step marked, quotes with wrong/right highlights, and the what's-wrong / right-idea panel.
  Understood topics as one-line rows.
- Earlier interviews (from spec 62) as a short list linking to their reports. Full transcript in a disclosure,
  Urdu runs right-to-left in Noto Naskh Arabic.
- This spec may edit these existing files and their unit tests: `client/src/pages/teacher/StudentReport.tsx`,
  `client/src/components/viva/ProbeTrail.tsx`.

## Explicit non-scope

- Score and override rules → spec 62 (latest attempt counts); otherwise unchanged.

## Steps

1. Read the cited v3 screen, DESIGN-SYSTEM.md and the reused files.
2. Write failing unit tests for the scope bullets, then implement until they pass. Rebuild from the prototype with
   the app's components and tokens; never paste prototype HTML, CSS or script.
3. Run the whole client unit suite, `tsc -b`, lint and build; record results in the Log.

## Done when

- [x] The breaking step of a trail is marked and labelled; wrong and right words render with their styles. [unit]
- [x] Earlier attempts render as links; the change-mark form opens, saves and closes. [unit]
- [x] `cd client && npm test && npx tsc -b && npm run lint && npm run build` pass (lint: 0 errors). [static]

## Log

- **2026-12-13** — Rebuilt the teacher's student report with the assignment link and adjacent student controls, an
  ochre review line, the effective mark and topic verdict band, the inline mark editor, weak-topic probe trails,
  earlier interview links, and the transcript disclosure. Mark edits retain the examiner's mark, validate the
  existing half-point and reason rules, and refresh the existing report, class, and Home queries. Review
  resolution and marking retry use their existing routes. Verified answer offsets, explanations, exposing
  questions, self-corrections, and the legacy explanation fallback remain available.

- **Implementation decisions.** The report DTO supplies neither language metadata nor styled summary spans.
  The header reports detectable scripts in student answers because Latin-script answers can be English or
  Roman Urdu, and the summary uses the server's plain text. The header reads the existing class query for
  the assignment title and adjacent links in the default class-results order. An earlier attempt has no
  roster row of its own, so the navigation falls back to an unambiguous name-and-roll match. The shared
  PageHead has no avatar slot, so the report composes its heading with the existing Avatar and Button.
  Understood topics show their finding on one line and expose any retained evidence in a disclosure.
  The spec's TSX tests are loaded from the existing report model test entry because the Node glob matches
  only `.test.ts` files.

- **Browser assertion changes.** In `teacher-report.spec.ts`, the override test locates “Change mark,”
  “New mark,” and “Reason, kept with the mark.” The reload checks now assert “Changed by you” and the
  separate “Examiner mark 6.5,” and the reason assertion uses “Reason for mark change.” The test also checks
  that the editor collapses and hides its field after saving. The flagged-report test now locates “Worth a
  look” and “Mark is fine” and still checks that the notice clears and the resolve request was sent. The
  `fixtures/screens.ts` report fixture waits for “Where understanding broke” and the assignment back link
  so the accessibility and screenshot checks see the loaded roster navigation. No test was marked fixme
  for this spec. Playwright regenerated only the 1440px and 390px report baselines.

- **Verification.** The three initial report regressions failed before implementation. The final focused
  run passed 13 tests, including four new report render and mutation tests. All 152 client unit tests passed
  with zero failures or skips. Client typecheck, lint, and build passed. Lint reported zero errors and 17
  existing warnings. Vite reported its existing chunk-size warning. The full mocked Playwright suite passed
  38 tests with the existing spec 35 skip. After the final heading focus-style adjustment, all nine
  report-related browser checks passed and both report baselines passed again with snapshot updates disabled.

- No requirements-tagged checks to defer. GitHub issue and PR steps were skipped because the repository has
  no remote.
