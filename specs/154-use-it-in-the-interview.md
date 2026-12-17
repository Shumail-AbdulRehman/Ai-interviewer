# Spec 154 — Use it all in the live interview

**Status:** Done
**Depends on:** 146, 147, 148, 151, 153
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/tests/vivaConversationFlow.test.ts`
**Reuses:** `server/src/viva/live/simplify.default.ts` (spec 147), `server/src/viva/live/session.ts`, `server/src/viva/live/session.default.ts`, `server/src/viva/live/preparedQuestions.ts`, `server/src/viva/audio/voiceOutput.ts`, `server/tests/vivaSessionHarness.ts`

## Goal

A live interview uses the three steps, the new lines, the variety, the extra time and the slower voice.

## Scope

- When the student did not understand: say the short line from spec 153 at once, get the simpler wording meanwhile, then speak it. If that fails, use a prepared question about the same point. If there is none, repeat the question.
- Store the step with the question. The model's judgement is not asked for such a turn, and no mark point changes.
- Give the examiner the student's kind of follow-up, the everyday setting and how its last two lines began.
- Use the student's topic order and first question. When a first question is double, as in older courses, prefer another version of it.
- When the interview gets more time, move both timers and send the new end time. Say the one-minute line only before the real end.
- Send `speechRate`, and allow for slower playback where the server waits for a clip to end. Today it waits for the normal length plus 3 seconds.
- A reconnect at any step asks the latest wording again and goes on with the same order and plan.
- This spec may edit: the files under Reuses and their tests.

## Explicit non-scope

- Changing how long the examiner waits for an answer → spec 142 decides to leave it.

## Reuse first

- `speak`, `preface`, `repeat`, `aboutPoint` and the test harness.

## Steps

1. Wire the simpler wording.
2. Wire the variety.
3. Wire the time and the speed.
4. Test whole conversations in the harness.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaConversationFlow.test.ts` passes: three steps about one point and then moving on; a failed rewording uses a prepared question; talking over the short line cancels nothing that was saved; more time moves the end to 15 minutes; a reconnect at step 2 goes on at step 3; two students get different first questions. [unit]
- [x] An interview without any such request sends the same kinds of messages in the same order as before. [unit]
- [x] `cd server && npm test` passes with 0 failures. [unit]
- [x] `cd server && npx tsc --noEmit && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude, at the user's request) — Wired into the live session. A failed rewording uses the recorded question about the same point, never the easier question.
