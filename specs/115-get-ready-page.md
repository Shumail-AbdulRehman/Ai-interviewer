# Spec 115 — Get ready page

**Status:** Done
**Depends on:** 103, 104
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/src/pages/student/GetReady.tsx`, `client/tests/getReady.test.ts`
**Reuses:** `design/v3/get-ready.html`, `client/src/lib/audioDevices.ts`

## Goal

The sound and microphone check happens once, on its own page, right before the interview.

## Scope

- Two steps with real checks and the real level, a short explanation of how it works, and Start interview.
- Blocked microphone, no microphone, changed device and an interview that closed in the meantime.
- Arriving at the live page without this check leads here first. Rejoining skips the check.
- This spec may edit: `client/src/components/viva/SetupCheck.tsx`.
- Fix or replace older tests that only describe the old look; keep what they prove about behaviour.

## Explicit non-scope

- The interview → spec 116.

## Reuse first

- Everything in **Reuses**, the existing API calls and the existing models. Do not write a second version of a rule that already exists.
- Only tokens from `DESIGN-SYSTEM.md`.

## Steps

1. Write the pure logic and its test.
2. Build the part to match the approved design at 1440 and 390 pixels.
3. Run the checks below and record the counts.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/getReady.test.ts` passes: Start stays off until both steps are done, and each microphone problem has its own message. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-15** — Built by Claude at the user's request, as an exception to Codex building the specs. Two checks are required, microphone and sound. A quiet place is shown as advice and does not block Start.
- Checked on the finished code: all 205 client unit tests, client typecheck, lint (0 errors) and build.
- No issue or PR: the repository has no remote.
