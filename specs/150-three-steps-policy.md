# Spec 150 — Three steps before moving on

**Status:** Done
**Depends on:** 143
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/tests/vivaThreeSteps.test.ts`
**Reuses:** `server/src/viva/live/policy.ts`

## Goal

The rules give a student three chances to understand a question, without harm to the marks.

## Scope

- For each question, the first three requests give steps 1, 2 and 3. The fourth moves on to the next topic with a kind line.
- Such a request no longer counts as "I don't know". Today the second one does, and two of them end the topic as stuck.
- A step is the same question again: it uses up no question of the topic and no question of the point.
- A new question starts again at step 1. After a reconnect the count goes on where it was.
- Saying "I don't know" stays as it is: one easier prepared question, then the next topic.
- The topic order comes from outside, so it can differ for each student. Without one, the order stays as today.
- This spec may edit: `policy.ts` and `vivaPolicy.test.ts`.

## Explicit non-scope

- More time → spec 151.
- What is said at each step → spec 147.

## Reuse first

- `recordIntent`, `replayAnswer` and the `rephrase` action, which the website already shows as "Rephrasing the question".

## Steps

1. Change the rule and the replay together.
2. Test the steps, the reset and the reconnect.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaThreeSteps.test.ts tests/vivaPolicy.test.ts` passes: steps 1 to 3, then moving on; no effect on the stuck count; a replay gives the same state; a given topic order is kept. [unit]
- [x] `cd server && npm test` passes with 0 failures. [unit]
- [x] `cd server && npx tsc --noEmit && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude, at the user's request) — Three steps, then moving on. Asking for help no longer counts as "I don't know".
