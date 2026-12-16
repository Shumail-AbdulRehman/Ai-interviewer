# Spec 110 — Results of one assignment

**Status:** Done
**Depends on:** 104
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/tests/resultsRound5.test.ts`
**Reuses:** `design/v3/results.html`, `client/src/lib/classSummary.ts`, `client/src/lib/classViewModel.ts`

## Goal

The results page has the approved look and keeps everything it does today.

## Scope

- Sentence, number strip, topics as stacked bars, histogram, interviews each day, students table, selecting students and giving retakes.
- All current states: open, preparing, failed, nobody yet, interviewing now.
- This spec may edit: `client/src/pages/teacher/AssignmentClass.tsx`, `client/src/components/viva/RetakePanel.tsx`.
- Fix or replace older tests that only describe the old look; keep what they prove about behaviour.

## Explicit non-scope

- The report → spec 111.
- Marks across the course → spec 109.

## Reuse first

- Everything in **Reuses**, the existing API calls and the existing models. Do not write a second version of a rule that already exists.
- Only tokens from `DESIGN-SYSTEM.md`.

## Steps

1. Write the pure logic and its test.
2. Build the part to match the approved design at 1440 and 390 pixels.
3. Run the checks below and record the counts.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/resultsRound5.test.ts` passes: each state shows the right words and actions, and retake selection works as before. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-15** — Built by Claude at the user's request, as an exception to Codex building the specs.
- Checked on the finished code: all 205 client unit tests, client typecheck, lint (0 errors) and build.
- No issue or PR: the repository has no remote.
