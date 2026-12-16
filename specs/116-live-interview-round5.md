# Spec 116 — Live interview

**Status:** Done
**Depends on:** 115
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/src/components/viva/Floor.tsx`, `client/tests/liveRound5.test.ts`
**Reuses:** `design/v3/live.html`, `client/src/hooks/useVivaVoice.ts`, `client/src/lib/vivaSessionReducer.ts`

## Goal

The live interview shows who has the floor with the sliding blue half. How the interview works does not change.

## Scope

- Examiner and You side by side on a laptop, stacked on a phone. Question, the student's words, Repeat question, I need a moment, topic progress, one minute left, leave.
- Reconnecting, failed, left and finished.
- Long questions and Urdu fit at 1366 by 650 and 390 by 664.
- This spec may edit: `client/src/pages/student/LiveInterview.tsx`, `client/src/lib/liveViewModel.ts`.
- Fix or replace older tests that only describe the old look; keep what they prove about behaviour.

## Explicit non-scope

- Socket, turn rules and marking → spec 100.

## Reuse first

- Everything in **Reuses**, the existing API calls and the existing models. Do not write a second version of a rule that already exists.
- Only tokens from `DESIGN-SYSTEM.md`.

## Steps

1. Write the pure logic and its test.
2. Build the part to match the approved design at 1440 and 390 pixels.
3. Run the checks below and record the counts.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/liveRound5.test.ts` passes: each phase gives the floor to the right side and shows the right words and buttons. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-15** — Built by Claude at the user's request, as an exception to Codex building the specs. The blue half is part of `client/src/pages/student/LiveInterview.tsx`; a separate `Floor.tsx` was not needed. Browser checks found that the buttons were cut off on a small phone and that a long answer did not keep the newest words in view; both fixed.
- Checked on the finished code: all 205 client unit tests, client typecheck, lint (0 errors) and build.
- No issue or PR: the repository has no remote.
