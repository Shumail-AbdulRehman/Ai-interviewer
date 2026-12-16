# Spec 27 — Assignment class view page

**Status:** Done
**Depends on:** Spec 07, Spec 13
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/src/pages/teacher/AssignmentClass.tsx`, `client/src/lib/classViewModel.ts`, `client/tests/classViewModel.test.ts`, `specs/inventory/27-class-view-page.md`
**Reuses:** `design/v3/results.html`, `design/v3/states.html`, `DESIGN-SYSTEM.md#colour-tokens`, `client/src/components/viva/ui/`, `client/src/api/viva.api.ts`

## Goal

For one assignment, the teacher sees which topics the class did not understand (weakest first, with the most common
mistake), how scores spread, and every student with per-topic marks and score, and can open any student's report.

## Scope

- Layout from `design/v3/results.html`: page head (title, dates, "Topics" secondary link → topics page); attention
  notices (missed students with "Give new slots", flagged reports count); "Topic understanding" list: `TopicBar` per
  topic with counts, core/extra badge, the common mistake line ("12 students thought …"); right column: score
  distribution histogram (11 bars, bars below 5 in `red`, others `ink-4`), median, below-5 count, interviewed x/y,
  average length.
- Students table: name + roll, slot time, verdict marks per topic (column headers = topic short names in the same
  weakest-first order, legend above), score (`ScoreText`, "edited" badge when the teacher changed it), status badge,
  needs-review dot; filter `SegmentedFilter` All / Needs review / Missed / Below 5; sort by score or name; row click →
  report (`/teacher/attempts/:attemptId`); rows without an attempt are not links (missed rows show "Give new slot").
- States: loading skeleton; before any interview: "Interviews start {date}." with the schedule count; error notice.
  Polls every 30 s while status counts include in_interview or marking.
- `classViewModel.ts`: filtering, sorting, histogram bar heights (max-normalised), topic short labels (≤ 14 chars,
  ellipsis), counts aria-labels ("Hash collisions: 9 understood, 14 partly, 19 not understood").

## Explicit non-scope

- Report page → spec 28. Routes → spec 32.

## Reuse first

- `TopicBar`, `VerdictMark`, `ScoreText`, `SegmentedFilter`, `Notice` from spec 13; `vivaKeys.class`.

## Steps

1. Model + tests. 2. Page with states.

## Done when

- [x] `node --experimental-strip-types --test tests/classViewModel.test.ts` passes: "Below 5" keeps only effective
      scores < 5; "Missed" keeps missed rows; unmarked rows sort last in score order; histogram heights are relative to
      the tallest bin; aria-label text matches the example; long topic names are shortened with an ellipsis. [unit]
- [x] `npm test` (client) passes with 0 failures; count in the Log. [unit]
- [x] No raw hex or palette class in the page (grep in the Log). [static]
- [x] `specs/inventory/27-class-view-page.md` lists the page and model. [static]
- [x] `npx tsc -b` and `npm run lint` pass with 0 errors and no new warnings. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Added the assignment class view with missed-slot and review notices, weakest-first topic bars and common
  mistakes, an 11-bin score histogram, and a responsive gradebook with filters, sorting, and report links. The page uses
  the API's effective scores, topic order, and aggregates. It polls every 30 seconds during interviews or marking.
  - The bulk retake button sends one request per missed student in sequence because the API exposes a per-participant
    endpoint. Successful slots are reflected in the class cache before class and teacher-home revalidation. Partial
    failures show the number affected and the first API error.
  - Slot times display in the viewer's local time because the class DTO has no assignment timezone. Assignment dates
    are calendar days and use the existing assignment date formatter. The approved mockup includes export and search.
    The implementation follows the spec's Topics action and filter set.
  - The focused file passed 7 tests. The full client suite passed 62 tests, with 0 failures and 0 skips.
    `npx tsc -b`, `npm run lint`, and `npm run build` passed. Lint reported 0 errors and the same 27 baseline warnings.
    A separate in-memory Vite build bundled the new page directly because the app route table still belongs to spec 32.
    Browser and end-to-end verification belong to spec 33.
  - The design token scan returned zero matches (exit 1).

    ```sh
    rg -n --pcre2 '#[[:xdigit:]]{3,8}\b|(?:bg|text|border|ring|fill|stroke|from|via|to|outline|decoration|divide|shadow|accent|caret)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3}\b|(?:bg|text|border|ring|fill|stroke|from|via|to)-(?:black|white)\b' client/src/pages/teacher/AssignmentClass.tsx
    ```

  - No Done-when items were deferred. GitHub issue and PR steps were skipped because the repository has no remote.
