# Spec 144 — Check for one short question

**Status:** Done
**Depends on:** 142
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/src/viva/live/oneQuestion.ts`, `server/tests/vivaOneQuestion.test.ts`
**Reuses:** `server/src/viva/live/wording.ts`

## Goal

The server can tell whether a line asks one short thing, and can cut a double question down to its first part.

## Scope

- Pure functions without I/O, for English, Roman Urdu and Urdu script.
- Double: more than one question mark, or a second question joined with "and", "or", "but" or a semicolon. Allowed: two short facts in one question of at most 14 words when neither is a why or how. One question that compares two things is not double: "Why does one use fixed pieces and the other use parts?"
- First part: return the first question alone when it can stand by itself. Otherwise say that it cannot be cut.
- Too long: more than 16 words in the question, or more than 8 in the opening clause.
- Asks the student to reword: lines such as "Can you say it in easy words?" or "What would you like me to repeat?" are never an examiner's question. This happened in real interviews.

## Explicit non-scope

- Using the check for live lines → spec 148.
- Using it for prepared questions → spec 149.

## Reuse first

- `normalizeSpeech` and the question words of `wording.ts`.

## Steps

1. Write the cases first, invented ones only: no student's words may enter this public repository.
2. Write the functions.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaOneQuestion.test.ts` passes with at least 30 named lines: double, allowed pairs, comparisons, too long, and rewording requests, in all three forms. [unit]
- [x] `cd server && npm test` passes with 0 failures. [unit]
- [x] `cd server && npx tsc --noEmit && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude, at the user's request) — Two-question check, also in Urdu. A replay of past questions showed that "You said X; what happens?" is a statement and a question: it is split, not cut.
