# Spec 108 — Assignments page

**Status:** Done
**Depends on:** 103, 104
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/src/pages/teacher/Assignments.tsx`, `client/src/lib/assignmentsModel.ts`, `client/tests/assignmentsModel.test.ts`
**Reuses:** `design/v3/assignments.html`

## Goal

A teacher sees all assignments of one course and can filter them.

## Scope

- Rows with state, deadline, who took it, median and what needs checking. Tabs for all, open and closed, and a search.
- Fix or replace older tests that only describe the old look; keep what they prove about behaviour.

## Explicit non-scope

- Results of one assignment → spec 110.
- Creating one → spec 112.

## Reuse first

- Everything in **Reuses**, the existing API calls and the existing models. Do not write a second version of a rule that already exists.
- Only tokens from `DESIGN-SYSTEM.md`.

## Steps

1. Write the pure logic and its test.
2. Build the part to match the approved design at 1440 and 390 pixels.
3. Run the checks below and record the counts.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/assignmentsModel.test.ts` passes: filters, search and state words are right. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-15** — Built by Claude at the user's request, as an exception to Codex building the specs.
- Checked on the finished code: all 205 client unit tests, client typecheck, lint (0 errors) and build.
- No issue or PR: the repository has no remote.
