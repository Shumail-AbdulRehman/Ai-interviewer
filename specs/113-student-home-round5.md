# Spec 113 — Student home

**Status:** Done
**Depends on:** 103, 104
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/src/lib/studentHomeModel.ts`, `client/tests/studentHomeModel.test.ts`
**Reuses:** `design/v3/student-home.html`, `design/v3/states.html`, `client/src/lib/myInterviewModel.ts`

## Goal

The student's home shows the next interview first, then progress, deadlines and interview length.

## Scope

- Next interview, progress by course, coming up with real dates, interview length, all interviews with tabs.
- Rejoin, retake, nothing open, no course, missed and loading. No marks and no feedback anywhere.
- This spec may edit: `client/src/pages/student/MyInterview.tsx`.
- Fix or replace older tests that only describe the old look; keep what they prove about behaviour.

## Explicit non-scope

- One course → spec 114.
- Microphone check → spec 115.

## Reuse first

- Everything in **Reuses**, the existing API calls and the existing models. Do not write a second version of a rule that already exists.
- Only tokens from `DESIGN-SYSTEM.md`.

## Steps

1. Write the pure logic and its test.
2. Build the part to match the approved design at 1440 and 390 pixels.
3. Run the checks below and record the counts.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/studentHomeModel.test.ts` passes: the next interview, date bars, progress counts and every state are right, and no mark is shown. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-15** — Built by Claude at the user's request, as an exception to Codex building the specs. No student page shows a mark; a browser check looks for one on every student page.
- Checked on the finished code: all 205 client unit tests, client typecheck, lint (0 errors) and build.
- No issue or PR: the repository has no remote.
