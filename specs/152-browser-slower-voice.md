# Spec 152 — Slower voice and moving end time in the browser

**Status:** Done
**Depends on:** 143
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/tests/mp3Playback.test.ts`
**Reuses:** `client/src/lib/mp3Playback.ts`, `client/src/hooks/useVivaVoice.ts`, `client/src/lib/vivaSessionReducer.ts`

## Goal

The examiner is heard a little slower in a natural voice, and the last-minute cue follows the new end time.

## Scope

- Play at the `speechRate` from `ready`, keeping the voice's pitch. Without the field, or with a value outside 0.8 to 1, play at normal speed.
- Browsers that cannot stream MP3 use another way to play, which would also make the voice deeper. Keep normal speed there.
- Read `closingNotice` from `topic.progress` and use it for "About one minute left". An end time that only moves is not a new topic: the counter stays.
- This spec may edit: `mp3Playback.ts`, `useVivaVoice.ts`, `vivaSessionReducer.ts`, and their tests.

## Explicit non-scope

- Sending the fields → spec 154.
- The teacher's recording plays at normal speed, as today → spec 142 changes only the live voice.

## Reuse first

- The existing player and `parseVivaFrame`.

## Steps

1. Read the new fields.
2. Set the speed and keep the pitch.
3. Test with a stand-in player.

## Done when

- [x] `cd client && node --import tsx --test tests/mp3Playback.test.ts` passes: the player gets 0.9 with its pitch kept, the other way stays at 1, and a missing or wrong value gives 1. [unit]
- [x] `cd client && node --import tsx --test tests/vivaSessionReducer.test.ts` passes with a moved end time and an unchanged topic counter. [unit]
- [x] `cd client && npm test` passes with 0 failures. [unit]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude, at the user's request) — 0.9 speed with the pitch kept; the other way of playing stays at normal speed.
