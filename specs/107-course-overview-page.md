# Spec 107 — Course overview

**Status:** Done
**Depends on:** 103, 104
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/src/lib/courseModel.ts`, `client/tests/courseModel.test.ts`
**Reuses:** `design/v3/home.html`, `client/src/lib/teacherHomeModel.ts`

## Goal

Opening a course shows how the class is doing and what to do next.

## Scope

- Number strip, Needs you, marks by assignment, who took it, hardest topics, students to help.
- Keep today's actions: give retake, check marks, retry marking, open preparation, invite students.
- Empty course: invite students, then create the first assignment.
- This spec may edit: `client/src/pages/teacher/Home.tsx`.
- Fix or replace older tests that only describe the old look; keep what they prove about behaviour.

## Explicit non-scope

- Full student list → spec 109.
- All assignments → spec 108.

## Reuse first

- Everything in **Reuses**, the existing API calls and the existing models. Do not write a second version of a rule that already exists.
- Only tokens from `DESIGN-SYSTEM.md`.

## Steps

1. Write the pure logic and its test.
2. Build the part to match the approved design at 1440 and 390 pixels.
3. Run the checks below and record the counts.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/courseModel.test.ts` passes: students to help, hardest topics and every action's target are right. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-15** — Built by Claude at the user's request, as an exception to Codex building the specs. The page is `client/src/pages/teacher/Home.tsx`.
- Checked on the finished code: all 205 client unit tests, client typecheck, lint (0 errors) and build.
- No issue or PR: the repository has no remote.
