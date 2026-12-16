# Spec 105 — Course sidebar and phone header

**Status:** Done
**Depends on:** 103, 104
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/tests/shellRound5.test.ts`
**Reuses:** `design/v3/shell.js`, `design/v3/home.html`, `design/v3/student-home.html`, `DESIGN-SYSTEM.md#layout`

## Goal

Both roles get the approved sidebar with their courses, and phones get the course menu and tabs.

## Scope

- Teacher: All courses, each course with count of what needs them, the open course with its three pages, New course, account.
- Student: Home, courses with open interviews, Join a course, account.
- Long course names, many courses, no course yet, loading and error.
- This spec may edit: `client/src/layouts/AppShell.tsx`, `client/src/lib/shellModel.ts`.
- Fix or replace older tests that only describe the old look; keep what they prove about behaviour.

## Explicit non-scope

- Page content → spec 106-117.
- Signed-out pages → spec 117.

## Reuse first

- Everything in **Reuses**, the existing API calls and the existing models. Do not write a second version of a rule that already exists.
- Only tokens from `DESIGN-SYSTEM.md`.

## Steps

1. Write the pure logic and its test.
2. Build the part to match the approved design at 1440 and 390 pixels.
3. Run the checks below and record the counts.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/shellRound5.test.ts` passes: the open course and page are marked, counts are right, and a student never gets a teacher link. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-15** — Built by Claude at the user's request, as an exception to Codex building the specs. One shell serves both roles: sidebar from 901 px, course switcher and tabs below it.
- Checked on the finished code: all 205 client unit tests, client typecheck, lint (0 errors) and build.
- No issue or PR: the repository has no remote.
