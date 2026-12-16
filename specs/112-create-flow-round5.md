# Spec 112 — New assignment, preparation and topics

**Status:** Done
**Depends on:** 104
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/tests/createRound5.test.ts`
**Reuses:** `design/v3/create.html`, `design/v3/states.html`, `client/src/lib/newAssignmentModel.ts`

## Goal

Creating an assignment has the approved look, with a live view of what students will see.

## Scope

- Form with PDF, title and deadline, and the student preview beside it. Preparation steps, PDF errors and retry. Topics page in the new look.
- This spec may edit: `client/src/pages/teacher/NewAssignment.tsx`, `client/src/pages/teacher/PrepareProgress.tsx`, `client/src/pages/teacher/Topics.tsx`.
- Fix or replace older tests that only describe the old look; keep what they prove about behaviour.

## Explicit non-scope

- What students really see → spec 113.

## Reuse first

- Everything in **Reuses**, the existing API calls and the existing models. Do not write a second version of a rule that already exists.
- Only tokens from `DESIGN-SYSTEM.md`.

## Steps

1. Write the pure logic and its test.
2. Build the part to match the approved design at 1440 and 390 pixels.
3. Run the checks below and record the counts.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/createRound5.test.ts` passes: checks, errors and the preview text are right. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-15** — Built by Claude at the user's request, as an exception to Codex building the specs.
- Checked on the finished code: all 205 client unit tests, client typecheck, lint (0 errors) and build.
- No issue or PR: the repository has no remote.
