# Spec 114 — Student course page

**Status:** Done
**Depends on:** 113
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/src/pages/student/Course.tsx`, `client/tests/studentCourse.test.ts`
**Reuses:** `design/v3/student-course.html`, `client/src/lib/studentHomeModel.ts`

## Goal

A student can open one course and see its interviews.

## Scope

- The open interview, progress and every interview of that course. A course the student is not in shows Page not found.
- Fix or replace older tests that only describe the old look; keep what they prove about behaviour.

## Explicit non-scope

- Joining a course → spec 117.

## Reuse first

- Everything in **Reuses**, the existing API calls and the existing models. Do not write a second version of a rule that already exists.
- Only tokens from `DESIGN-SYSTEM.md`.

## Steps

1. Write the pure logic and its test.
2. Build the part to match the approved design at 1440 and 390 pixels.
3. Run the checks below and record the counts.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/studentCourse.test.ts` passes: only that course's interviews appear. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-15** — Built by Claude at the user's request, as an exception to Codex building the specs. The page file is `client/src/pages/student/StudentCourse.tsx`, not `Course.tsx` as planned.
- Checked on the finished code: all 205 client unit tests, client typecheck, lint (0 errors) and build.
- No issue or PR: the repository has no remote.
