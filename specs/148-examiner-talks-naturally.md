# Spec 148 — The examiner talks more naturally

**Status:** Done
**Depends on:** 144, 145
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/tests/vivaNaturalLines.test.ts`
**Reuses:** `server/src/viva/live/examinerPrompt.ts`, `server/src/viva/live/examinerTurn.ts`, `server/src/viva/live/oneQuestion.ts` (spec 144)

## Goal

Follow-up questions are short, easy, about one thing, and do not all start the same way.

## Scope

- New version of the examiner's prompt. Short everyday sentences, as in a friendly talk. Shorter limits: 16 words for a question, 8 for the opening clause.
- Tell the model how its last two lines began and which kind of follow-up to prefer now. It may choose another kind when the answer needs it.
- Rewording for a student who did not understand leaves this prompt. It only reports that this happened.
- Check every line for one short question. Cut a double question to its first part instead of throwing it away. Use a prepared question only when nothing can be kept.
- Drop an opening clause that starts like one of the last two lines, if the question can stand without it. Hold such a clause back until the question is there, because speech starts early.
- This spec may edit: `examinerPrompt.ts`, `examinerTurn.ts` and their existing tests.

## Explicit non-scope

- Giving the new inputs real values → spec 154.
- Rewording a question → spec 147.

## Reuse first

- `checkSpokenLine`, `questionProblem` and `mirrorProblem`.

## Steps

1. Change the prompt and raise its version.
2. Add the checks.
3. Update the tests that fix the old limits.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaNaturalLines.test.ts` passes: a double line is spoken as its first part; a third "You said" in a row loses its opening clause before any sound; a long line is cut to its question; a request to reword is reported without a spoken line. [unit]
- [x] `cd server && npm test` passes with 0 failures. [unit]
- [x] `cd server && npx tsc --noEmit && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude, at the user's request) — Prompt v5. A repeated opening is left out when the question is clear without it.
