# Spec 106 — All courses

**Status:** Done
**Depends on:** 103, 104
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/src/pages/teacher/Courses.tsx`, `client/src/lib/coursesModel.ts`, `client/tests/coursesModel.test.ts`
**Reuses:** `design/v3/courses.html`

## Goal

A teacher sees every course, what needs them, and how many interviews were taken.

## Scope

- Number strip, Needs you across courses, interviews in the last 14 days, and one row per course with progress, trend and median.
- No course yet: one clear action to create the first.
- Fix or replace older tests that only describe the old look; keep what they prove about behaviour.

## Explicit non-scope

- One course → spec 107.
- Creating a course → spec 117.

## Reuse first

- Everything in **Reuses**, the existing API calls and the existing models. Do not write a second version of a rule that already exists.
- Only tokens from `DESIGN-SYSTEM.md`.

## Steps

1. Write the pure logic and its test.
2. Build the part to match the approved design at 1440 and 390 pixels.
3. Run the checks below and record the counts.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/coursesModel.test.ts` passes: totals, the order of what needs you, and a course with no assignment are right. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-15** — Built by Claude at the user's request, as an exception to Codex building the specs.
- Checked on the finished code: all 205 client unit tests, client typecheck, lint (0 errors) and build.
- No issue or PR: the repository has no remote.
