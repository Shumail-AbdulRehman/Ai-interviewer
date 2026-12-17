# Spec 126 — Tell students they are recorded

**Status:** Done
**Depends on:** 121
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/tests/recordingNotice.test.ts`, `client/tests/recordingNotice.test.tsx`
**Reuses:** `client/src/pages/student/GetReady.tsx`, `server/src/controllers/user.controller.ts`

## Goal

Before starting, a student reads that their voice is recorded, who can hear it and when it is deleted.

## Scope

- The account answer says whether recording is on and for how many days.
- The Get ready page shows the notice above the Start button only when recording is on.
- This spec may edit: `user.controller.ts`, `GetReady.tsx`, `SetupCheck.tsx`, `account.ts`.

## Explicit non-scope

- A consent record in the database → spec 120 decided that a notice is enough.

## Reuse first

- The account query `useAccount`.

## Steps

1. Add the two values to the account answer.
2. Show the notice and test both cases.

## Done when

- [x] `cd client && npm test` covers the page with recording on (notice with the number of days) and off (no notice). [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-17** — Built by Claude. The role gate loads the account before the page, so the notice cannot be missed.
- Shown only when the server records.
