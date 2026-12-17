# Spec 134 — End and mark at the limit

**Status:** Done
**Depends on:** 131
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/tests/vivaConnectionLost.test.ts`
**Reuses:** `server/src/viva/jobs/completeAttempt.ts`, `server/src/viva/marking/markAttempt.ts`, `server/src/viva/scoring.ts`

## Goal

An interview that ended because the student could not return is marked fairly, and the teacher is asked to look at it.

## Scope

- When the cleanup ends an interview nobody returned to, store the existing `failureCode` as `CONNECTION_LOST` and make sure the start of the last disconnection is stored.
- Mark such an interview by the rules for a technical failure: incomplete, and topics that were never asked do not count.
- Add the review reason `connection_lost`, so the report is flagged for the teacher.
- An interview in which nothing was answered gets no mark, still flagged.
- This spec may edit: `completeAttempt.ts`, `markAttempt.ts`.

## Explicit non-scope

- The words and the retake button for the teacher → spec 139.
- Marking old interviews again → spec 130 changes new interviews only.

## Reuse first

- `scoreAttempt` already has the rule for a technical failure. Do not add a second rule.

## Steps

1. Store the reason when the interview ends.
2. Use it when marking.
3. Test with the marking fixtures in `server/tests/vivaFixtures.ts`.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaConnectionLost.test.ts` passes: one of four topics answered well gives an incomplete mark that is not pulled down and is flagged; no answers give no mark; leaving, finishing and running out of time are marked as before. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude) — Built. A topic that was cut short counts only the points that were asked. Server suite 708 of 708, client suite 238 of 238.
