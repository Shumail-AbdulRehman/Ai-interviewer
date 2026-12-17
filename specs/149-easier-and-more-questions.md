# Spec 149 — Easier prepared questions, and more of them

**Status:** Done
**Depends on:** 144
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/src/viva/guide/hardWords.ts`, `server/tests/vivaEasyGuide.test.ts`
**Reuses:** `server/src/viva/guide/guidePrompt.ts`, `server/src/viva/guide/generateTopicGuide.ts`, `server/src/viva/contracts/topicGuide.ts`

## Goal

New courses get five different first questions for each topic, each short, easy and about one thing.

## Scope

- New version of the guide's prompt: at most 16 words, aim for 12; one thing in each question; easier words than now.
- Four other first questions instead of two, each from its own angle: why, a small case, what happens if, choosing between two, finding the mistake. All equally hard and about the same points.
- A short list of formal words with an easy one for each. A question with one of them fails its check, unless the word is part of the topic's name.
- Use the double-question check. The existing repair round asks for better ones, and what still fails is dropped as today.
- Guides already saved stay valid, with two other questions or none.
- This spec may edit: `guidePrompt.ts`, `generateTopicGuide.ts`, `topicGuide.ts` and their tests.

## Explicit non-scope

- Changing courses that exist → spec 142 decides to leave them.
- Picking one of the five → spec 145.

## Reuse first

- `isPreparedQuestion`, `checkOpeners` and the repair round.

## Steps

1. Change the schema and the prompt.
2. Add the checks.
3. Test with a stand-in model.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaEasyGuide.test.ts` passes: five first questions are kept when good; double, long and formal ones are repaired or dropped; a guide saved before this spec still loads. [unit]
- [x] `cd server && npm test` passes with 0 failures. [unit]
- [x] `cd server && npx tsc --noEmit && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude, at the user's request) — Prompt v8, five first questions. Deviation: style faults only ask for a repair. They never drop a topic or fail a guide.
