# Spec 147 — The same question in easier words

**Status:** Done
**Depends on:** 143, 144, 145
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/viva/live/simplify.ts`, `server/src/viva/live/simplify.default.ts`, `server/tests/vivaSimplify.test.ts`
**Reuses:** `server/src/viva/live/hints.ts`, `server/src/viva/live/examinerTurn.default.ts`, `server/src/viva/live/oneQuestion.ts` (spec 144), `server/src/viva/live/variety.ts` (spec 145)

## Goal

A question the student did not understand comes back as the same question, easier to understand.

## Scope

- A model call of its own with one job. It gets the question, what the student said about it, the topic, the point it is about, the step, the wordings already tried and the everyday setting.
- Step 1: the same question in easier words. If the student asked about one word, say that word in easy words first.
- Step 2: one short everyday example that shows what is being asked, then the same question.
- Step 3: only the first small part of the same question. The later parts follow as normal follow-ups on the same point.
- It never asks about another or an easier idea, and it never gives the answer. It may explain the question and any word the examiner used.
- Check each result: one question, short, at most 30 words with the example, easy English, not a wording already tried, not a request to the student to reword, and nothing that gives a point away.
- Time limit 3 seconds and one try. On any failure return a reason, so the interview can use a prepared question about the same point.
- Use the live model setting. Send no name and no id of the student.

## Explicit non-scope

- Counting the steps → spec 150.
- Speaking the result in the interview → spec 154.

## Reuse first

- `revealsPoint`, the language checks of the examiner prompt, and the OpenAI client setup of the examiner's reply.

## Steps

1. Write the prompt with a good and a bad example for each step.
2. Write the call, the checks and the time limit.
3. Test with a stand-in model.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaSimplify.test.ts` passes: each step builds its own request; a result that repeats, gives a point away, asks two things or asks the student to reword is refused; a slow or broken model gives a reason within 3 seconds. [unit]
- [x] `cd server && npm test` passes with 0 failures. [unit]
- [x] `cd server && npx tsc --noEmit && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude, at the user's request) — One model call with one job per step, 3 second limit.
