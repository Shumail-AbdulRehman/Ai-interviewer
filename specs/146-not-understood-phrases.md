# Spec 146 — Recognise by meaning that a student did not understand

**Status:** Done
**Depends on:** 142
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/src/viva/live/intentMeaning.ts`, `server/tests/vivaNotUnderstood.test.ts`
**Reuses:** `server/src/viva/live/turnIntent.ts`

## Goal

The examiner notices that a student did not understand the question, however the student says it and in any language.

## Scope

- The user: "there can be other words also other than I don't understand, like in Urdu etc., so shouldn't hardcode".
- The model decides by meaning. Write down what each kind of turn means, for the prompt of spec 148: the student is confused by the question, asks what a word in it means, wants it easier, shorter, explained or in another language, or answers with a question about the question. Say clearly that the examples are only examples and that any language counts.
- Tell apart: not understanding the question; not knowing the answer; hearing problems, which need a repeat; and an answer that also mentions being confused.
- The known phrases stay only as a shortcut that saves a second. Nothing may depend on them: a request that is in no list must work the same.
- When the model cannot be reached, the shortcut still works, and anything else is handled as today.

## Explicit non-scope

- The prompt itself → spec 148.
- What the examiner then says → spec 147.

## Reuse first

- `matchTurnIntent` and `turnIntentSchema`.

## Steps

1. Write the meanings.
2. Test that every kind of turn has one, and that requests outside the list go to the model.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaNotUnderstood.test.ts tests/vivaTurnIntent.test.ts` passes: each intent has a meaning; 15 unlisted requests in English, Roman Urdu and Urdu are not decided by the list. [unit]
- [x] `cd server && npm test` passes with 0 failures. [unit]
- [x] `cd server && npx tsc --noEmit && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude, at the user's request) — Changed at the user's request: the model decides by meaning, in any language. The list is only a shortcut.
