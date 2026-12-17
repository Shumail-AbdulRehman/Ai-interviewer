# Spec 137 — Stop the interview clock while offline

**Status:** Done
**Depends on:** 133
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/tests/vivaPausedClock.test.ts`
**Reuses:** `server/src/viva/live/session.ts`, `server/src/viva/live/offlineTime.ts` (spec 131)

## Goal

A student who returns has exactly the interview time they had when the connection was lost.

## Scope

- Give the session the stored disconnections, and take the running time from the rules of spec 131 wherever the session now subtracts the start time: the elapsed time, the two closing timers and the replay of stored messages.
- The share of time for each topic and the one-minute notice follow from this. Check them, do not change them.
- Thinking time that was granted before a drop is not granted again.
- The order of recorded sound stays as it is.
- This spec may edit: `session.ts`, `session.default.ts`, `server/tests/vivaSessionHarness.ts`.

## Explicit non-scope

- The clock the student sees → spec 136 takes it from `ready`, so it needs no change here.

## Reuse first

- The replay of stored messages in `session.ts` and the session test harness.

## Steps

1. Pass the disconnections in with the session's context.
2. Replace the direct subtractions.
3. Test a return at several moments.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaPausedClock.test.ts` passes: a return after 4 minutes goes on with the same question, the same elapsed time and the same closing time; a drop in the last minute; two drops; the same next question as without a drop. [unit]
- [x] No line in `session.ts` works out elapsed time without the rules of spec 131. [static]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude) — Built. A connection that closes during the goodbye finishes the interview normally. Server suite 708 of 708, client suite 238 of 238.
