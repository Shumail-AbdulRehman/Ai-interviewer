# Spec 117 — Sign in, joining and new course

**Status:** Done
**Depends on:** 105
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/src/pages/SignIn.tsx`, `client/src/pages/SignUp.tsx`, `client/src/pages/RoleOnboarding.tsx`, `client/src/pages/AuthcallBack.tsx`, `client/src/pages/JoinClassroom.tsx`, `client/src/pages/student/JoinCourse.tsx`, `client/src/pages/teacher/ClassroomCreate.tsx`, `client/src/layouts/AuthLayout.tsx`, `client/tests/entryRound5.test.ts`
**Reuses:** `design/v3/sign-in.html`, `design/v3/join.html`

## Goal

The first pages people see match the new design, and every page is reachable.

## Scope

- Sign in, sign up, choosing a role, joining with a link or code, and creating a course.
- Wire every new address in the router and show no outline on a focused page title. Remove pages and styles nothing uses.
- This spec may edit: `client/src/main.tsx`.
- Fix or replace older tests that only describe the old look; keep what they prove about behaviour.

## Explicit non-scope

- Browser tests → spec 118.

## Reuse first

- Everything in **Reuses**, the existing API calls and the existing models. Do not write a second version of a rule that already exists.
- Only tokens from `DESIGN-SYSTEM.md`.

## Steps

1. Write the pure logic and its test.
2. Build the part to match the approved design at 1440 and 390 pixels.
3. Run the checks below and record the counts.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/entryRound5.test.ts` passes: invite links and codes are read correctly, and every address has a page. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-15** — Built by Claude at the user's request, as an exception to Codex building the specs.
- Checked on the finished code: all 205 client unit tests, client typecheck, lint (0 errors) and build.
- No issue or PR: the repository has no remote.
