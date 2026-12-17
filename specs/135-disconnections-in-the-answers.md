# Spec 135 — Disconnections in the server's answers

**Status:** Done
**Depends on:** 131
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/tests/vivaDisconnectionViews.test.ts`
**Reuses:** `server/src/viva/results/studentReport.ts`, `server/src/viva/results/classView.ts`, `server/src/viva/student/studentInterviews.ts`

## Goal

Teachers see the real length of an interview and its disconnections. Students know the rules before they start.

## Scope

- The length of an interview leaves out offline time in the report, the class page and the student's list.
- The report has the number of disconnections, the total offline time, whether the connection ended the interview, and the participant, which the retake needs.
- The account answer has the limits: total seconds and number of returns.
- This spec may edit: `studentReport.ts`, `classView.ts`, `studentInterviews.ts`, `teacherActions.ts` (the fields it reads), `contracts/dto.ts`, `user.controller.ts`.

## Explicit non-scope

- The student's screens → spec 138.
- The teacher's screens → spec 139.

## Reuse first

- The rules of `offlineTime.ts` (spec 131). Do not repeat the arithmetic.

## Steps

1. Add the two columns to the queries.
2. Add the fields to the contract and the answers.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaDisconnectionViews.test.ts` passes: the same interview with and without a 4-minute gap has the same length in all three places; an attempt from before this feature shows no disconnections. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude) — Built. Server suite 708 of 708, client suite 238 of 238.
