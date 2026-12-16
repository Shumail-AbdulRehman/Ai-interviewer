# Spec 28 — Student report page

**Status:** Done
**Depends on:** Spec 07, Spec 13
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/src/pages/teacher/StudentReport.tsx`, `client/src/components/viva/ProbeTrail.tsx`, `client/src/lib/studentReportModel.ts`, `client/tests/studentReportModel.test.ts`, `specs/inventory/28-student-report-page.md`
**Reuses:** `design/v3/report.html`, `design/v3/states.html`, `DESIGN-SYSTEM.md#component-conventions`, `client/src/components/viva/ui/`, `client/src/api/viva.api.ts`

## Goal

The teacher sees, for one student, the score and one-line summary, then each topic weakest first: for not-understood
and partly topics, the trail of questions that dug into the answer with the wrong words highlighted, what is wrong and
the correct idea; and can change the score with a reason.

## Scope

- Header from `design/v3/report.html`: student name, roll, date, length; score 44px (`ScoreText`) "/10", "AI score
  6.5, changed by you" when edited; summary sentence; topic verdict strip.
- "Change score" inline panel (not a modal): number input 0–10 step 0.5, reason textarea (required, 3–500), Save /
  Cancel; on save invalidate report + class view. Fades in (240 ms).
- Needs-review notice when flagged with the reasons in plain words and "Mark as checked".
- Topics: `ProbeTrail` per non-understood/partly topic: steps with kind labels, question, answer inset with highlights
  (wrong = `red-tint` + wavy `red-soft` underline + `red` text; right = `blue-tint`), the breaking step's dot filled
  `red` with "Understanding broke here"; then "What's wrong" and "Correct idea" (`blue-tint` panel). Understood topics
  collapse to one evidence line.
- "Full transcript" disclosure at the bottom (speaker, time, text; Urdu runs `dir="rtl"` with the Urdu font).
- Marking states: `marking` → blue notice with spinner, polls 5 s; `marking_failed` → red notice with "Retry marking"
  (calls mark/retry); transcript still available in both.
- `studentReportModel.ts`: highlight segmentation (split answer text into plain/wrong/right runs from offsets, handling
  overlaps and out-of-range safely), score input validation, review reason labels, Urdu run detection.

## Explicit non-scope

- Report data shaping → spec 18. Routes → spec 32.

## Reuse first

- Spec 13 components; `ProbeTrail` lives in `components/viva/` beside `ui/` because only this page uses it (inventory entry).

## Steps

1. Model + tests. 2. ProbeTrail. 3. Page with states and the change-score panel.

## Done when

- [x] `node --experimental-strip-types --test tests/studentReportModel.test.ts` passes: offsets split text into the
      right runs; overlapping highlights merge with wrong winning; offsets past the end are clipped; score 7.3 and 10.5
      are invalid, 7.5 valid; a 2-char reason is invalid; Arabic-script text is detected as Urdu. [unit]
- [x] `npm test` (client) passes with 0 failures; count in the Log. [unit]
- [x] No raw hex or palette class in the page or ProbeTrail (grep in the Log). [static]
- [x] `specs/inventory/28-student-report-page.md` lists page, component and model. [static]
- [x] `npx tsc -b` and `npm run lint` pass with 0 errors and no new warnings. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Added the teacher's student report with the score summary and verdict strip, inline score override
  with a required reason, review resolution, weakest-first probe trails with verified highlights, and a timed transcript
  with Urdu-script runs. Marking polls every five seconds, and a failed mark can be retried with the transcript still
  available. Successful actions refresh the report and class queries, plus the teacher home when a classroom is selected.
  - The report uses the API's topic order, stored answer offsets, and display transcript text when supplied. The report
    DTO has no assignment title, adjacent attempts, language summary, or timezone. The header links back to the class view,
    uses the viewer's local time, and displays the roll only when supplied. Failed marking still permits the same teacher
    score override, as supported by the report API and the approved marking-failure state.
  - The focused file passed 8 tests. The full client suite passed 70 tests with 0 failures and 0 skips. `npx tsc -b`,
    `npm run lint`, and `npm run build` passed. Lint reported 0 errors and the same 27 pre-existing warnings. An in-memory
    Vite build also bundled the report entry and its styles directly. Route integration belongs to spec 32, and browser
    workflow verification belongs to spec 33.
  - The token scan returned no matches (exit 1).

    ```sh
    rg -n --pcre2 '#[[:xdigit:]]{3,8}\b|(?:bg|text|border|ring|fill|stroke|from|via|to|outline|decoration|divide|shadow|accent|caret)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3}\b|(?:bg|text|border|ring|fill|stroke|from|via|to)-(?:black|white)\b' client/src/pages/teacher/StudentReport.tsx client/src/components/viva/ProbeTrail.tsx
    ```

  - No Done-when checks required deferral. GitHub issue and PR steps were skipped because the repository has no remote.
