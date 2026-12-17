# Spec 145 — Different questions for each student

**Status:** Done
**Depends on:** 142
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/src/viva/live/variety.ts`, `server/tests/vivaVariety.test.ts`
**Reuses:** `server/src/viva/live/preparedQuestions.ts`

## Goal

Each student gets their own mix of questions about the same concepts, and a reconnect changes nothing.

## Scope

- Pure functions of a seed. The same seed always gives the same result.
- Order of topics: core topics in a mixed order, then the extra topics in a mixed order.
- First question: pick among a topic's versions by student, and move on by one for each new attempt, so a retake starts differently as long as there is another version.
- Kind of follow-up: a mixed order of why, use it in a case, predict, counterexample and compare. It moves on with each question, so one student does not hear the same kind twice in a row.
- Everyday setting for examples: one of at least 10, such as a shop, a kitchen, a bus, a phone or a cricket match. One per topic.
- The points that are checked are not touched, so every student is marked on the same concepts.

## Explicit non-scope

- Using the order and the first question in the interview → spec 154.
- More first questions in new courses → spec 149.

## Reuse first

- The hash that `preparedQuestions.ts` already uses to draw a first question.

## Steps

1. Write the functions.
2. Test that results are stable and spread evenly.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaVariety.test.ts` passes: same seed, same result; over 1,000 seeds no version, order or setting gets more than one and a half times its fair share; attempts 1 and 2 of one student start differently; every core topic stays in and before the extras. [unit]
- [x] `cd server && npm test` passes with 0 failures. [unit]
- [x] `cd server && npx tsc --noEmit && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude, at the user's request) — Topic order, first question, kind of follow-up and everyday place follow from the student and the attempt number.
