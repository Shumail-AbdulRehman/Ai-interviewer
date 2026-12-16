# Spec 109 — Students page with marks

**Status:** Done
**Depends on:** 103, 104
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/src/pages/teacher/ClassroomRoster.tsx`, `client/src/lib/studentsModel.ts`, `client/tests/studentsModel.test.ts`
**Reuses:** `design/v3/students.html`, `client/src/components/viva/InviteStudents.tsx`

## Goal

A teacher sees every student's marks across the course in one grid, and manages who is in the course.

## Scope

- Marks grid with trend and average, search, and a filter for a latest mark below 5. Each mark opens that report.
- Keep invite link, join requests and removing a student.
- Export marks as a CSV file made in the browser, safe to open in a spreadsheet.
- Fix or replace older tests that only describe the old look; keep what they prove about behaviour.

## Explicit non-scope

- The report → spec 111.

## Reuse first

- Everything in **Reuses**, the existing API calls and the existing models. Do not write a second version of a rule that already exists.
- Only tokens from `DESIGN-SYSTEM.md`.

## Steps

1. Write the pure logic and its test.
2. Build the part to match the approved design at 1440 and 390 pixels.
3. Run the checks below and record the counts.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/studentsModel.test.ts` passes: averages, trend, filter, missing marks and CSV escaping are right. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-15** — Built by Claude at the user's request, as an exception to Codex building the specs. A browser check found the page 604 px too wide on a phone; fixed.
- Checked on the finished code: all 205 client unit tests, client typecheck, lint (0 errors) and build.
- No issue or PR: the repository has no remote.
