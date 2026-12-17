# Spec 131 — Offline rules and data

**Status:** Done
**Depends on:** 130
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/viva/live/offlineTime.ts`, `server/prisma/migrations/20261218000000_interview_disconnections/migration.sql`, `server/tests/vivaOfflineTime.test.ts`
**Reuses:** `server/src/viva/live/interviewBudget.ts`, `server/prisma/schema.prisma`

## Goal

One small file knows the limits and answers every question about offline time. The attempt can store its disconnections.

## Scope

- Two new columns on `AssignmentInterviewAttempt`: the finished disconnections as a list (when the student was last heard, when they were back), empty by default, and the start of the disconnection that is going on, empty while connected.
- The limits from spec 130: 5 minutes in total, 3 returns, 30 seconds for a short drop.
- Rules as pure functions, each taking the moment as input: offline time so far, returns used and left, until when a student may come back, and how long the interview has really run at a given moment. The last one must also be right for moments before an earlier drop.
- Read the stored list safely. An unreadable or old value counts as no disconnections.
- This spec may edit: `server/prisma/schema.prisma`.

## Explicit non-scope

- Writing the columns → spec 133.
- Using the real running time in the interview → spec 137.
- Showing it → spec 135.

## Reuse first

- `HARD_CLOSE_SEC` stays the limit for time spent in the interview.

## Steps

1. Write the migration as an addition only, so the running version keeps working on the same database.
2. Write the rules and their test.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaOfflineTime.test.ts` passes: no drop, one, several, a drop of 29 and 31 seconds, exactly 5 minutes, after the third return, a moment before and during a drop, and an unreadable value. [unit]
- [x] The migration only adds: no DROP and no change of an existing column. [static]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude) — Built. Report length and disconnections also live in `offlineTime.ts` (`interviewTimes`). Server suite 708 of 708, client suite 238 of 238.
