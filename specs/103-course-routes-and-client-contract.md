# Spec 103 — Course routes and client contract

**Status:** Done
**Depends on:** 102
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/src/lib/courseTypes.ts`, `client/src/api/courses.api.ts`, `client/tests/courseRoutesRound5.test.ts`
**Reuses:** `client/src/lib/vivaTypes.ts`, `client/src/api/viva.api.ts`, `server/src/viva/contracts/courseDto.ts`

## Goal

The client can call the new endpoints and every new page has an address.

## Scope

- Addresses: all courses, a course's overview, assignments and students, a student's course, and Get ready. Keep the current address of every page that exists today, or redirect it.
- Types and query keys for the two endpoints.
- This spec may edit: `client/src/lib/vivaRoutes.ts`, `client/src/lib/vivaQueryKeys.ts`.
- Fix or replace older tests that only describe the old look; keep what they prove about behaviour.

## Explicit non-scope

- Pages at these addresses → spec 106-117.
- The sidebar → spec 105.

## Reuse first

- Everything in **Reuses**, the existing API calls and the existing models. Do not write a second version of a rule that already exists.
- Only tokens from `DESIGN-SYSTEM.md`.

## Steps

1. Write the pure logic and its test.
2. Build the part to match the approved design at 1440 and 390 pixels.
3. Run the checks below and record the counts.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/courseRoutesRound5.test.ts` passes: each address is built and matched, and old addresses still lead to the right page. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-15** — Built by Claude at the user's request, as an exception to Codex building the specs. Old teacher and student addresses still lead to the right page.
- Checked on the finished code: all 205 client unit tests, client typecheck, lint (0 errors) and build.
- No issue or PR: the repository has no remote.
