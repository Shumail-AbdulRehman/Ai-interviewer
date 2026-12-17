# Spec 153 — Friendly short lines

**Status:** Done
**Depends on:** 142
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/tests/vivaFriendlyLines.test.ts`
**Reuses:** `server/src/viva/audio/phrases.ts`

## Goal

The examiner reacts at once and kindly, and tells students that they may ask for an easier wording.

## Scope

- New group of lines for a student who did not understand, such as "Sure. Let me ask it in an easier way." Three versions, in English, Roman Urdu and Urdu script.
- New line for moving on after three steps: kind, without any hint about marks.
- Greeting: add that the student can say when a question is not clear. Keep each greeting at 25 words or fewer.
- Make the other lines easier where a word is formal, without changing their meaning.
- The worker records new and changed lines by itself when it starts. That is under 60 short clips, once.

## Explicit non-scope

- Playing them → spec 154.

## Reuse first

- The `variants` table and its neutral, female and male forms.

## Steps

1. Add and change the lines.
2. Test their length, forms and neutrality.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaFriendlyLines.test.ts` passes: every group has three versions in three forms, no line praises, corrects or speaks of marks, and no English line has a word from a formal list in the test. [unit]
- [x] `cd server && npm test` passes with 0 failures. [unit]
- [x] `cd server && npx tsc --noEmit && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude, at the user's request) — New lines for rewording and moving on; greetings invite the student to say when a question is not clear.
