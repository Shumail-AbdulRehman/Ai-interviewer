# Spec 151 — Up to 15 minutes when it is needed

**Status:** Done
**Depends on:** 150
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/tests/vivaMoreTime.test.ts`
**Reuses:** `server/src/viva/live/interviewBudget.ts`, `server/src/viva/live/policy.ts`

## Goal

An interview goes on, up to 15 minutes, while important points are still open. Otherwise it ends as today.

## Scope

- The first plan stays: 5 to 11 minutes by the size of the course, plus one minute to finish.
- Give more time once, shortly before the one-minute notice or when time runs out in the middle of an answer. Then the new plan ends at 14 minutes, with one minute to finish.
- Only when needed: a core topic not opened yet, or a core topic with points that are half right, mixed up or not asked because time ran out. Not for a topic the student could not answer at all, and not for extra topics.
- After getting more time, go to core topics not opened, then to the weak points. End as soon as nothing useful is left, also at 11 minutes.
- The last moment is 15 minutes for everybody. The stored end of the interview follows from it: 15 minutes plus the 5 offline minutes.
- The answer at which it happened says so in its record, so a reconnect gives the same plan again.
- This spec may edit: `interviewBudget.ts`, `policy.ts`, `vivaInterviewBudget.test.ts` and `vivaPolicy.test.ts`.

## Explicit non-scope

- Timers and the message to the browser → spec 154.
- The time between two booked students, 12 minutes: new courses have open times, so a longer interview blocks nobody → spec 155 checks it.

## Reuse first

- `weakTopics`, `revisitTargets` and `nextStep`.

## Steps

1. Add the rule for needing more time.
2. Add the new plan to the interview's state.
3. Test each reason and each refusal.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaMoreTime.test.ts tests/vivaInterviewBudget.test.ts` passes: strong answers end as today; an unopened or half-answered core topic gives more time, once; a topic of "I don't know" answers does not; nothing goes past 900 seconds; a replay gives the same plan. [unit]
- [x] `cd server && npm test` passes with 0 failures. [unit]
- [x] `cd server && npx tsc --noEmit && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude, at the user's request) — Deviation: decided once, just before the last minute. A second check at the very end was not needed, because an open core topic already counts then. The extra time also goes to points left out for lack of time.
