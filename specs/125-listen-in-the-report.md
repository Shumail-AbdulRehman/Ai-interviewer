# Spec 125 — Listen in the student report

**Status:** Done
**Depends on:** 124
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/src/lib/recordingModel.ts`, `client/src/lib/recordingPlayer.ts`, `client/src/hooks/useRecording.ts`, `client/src/components/viva/RecordingPlayer.tsx`, `client/tests/recordingModel.test.ts`, `client/tests/recordingPlayer.test.ts`, `client/tests/recordingPlayer.test.tsx`
**Reuses:** `client/src/components/viva/Transcript.tsx`, `DESIGN-SYSTEM.md#component-conventions`

## Goal

The teacher plays the whole interview or one line of it, next to the transcript.

## Scope

- A bar in the transcript section: play and pause, 10 seconds back and forward, a slider, the time, and speeds 1, 1.25, 1.5 and 2.
- A play button on each transcript line that has sound. It plays only that line. The line being played is highlighted.
- The next piece is fetched early, so there is no gap. A piece that fails says so and can be tried again.
- It says on which day the audio is deleted. An interview without audio looks as it did before.
- Works with the keyboard and at 320 px.
- This spec may edit: `Transcript.tsx`, `StudentReport.tsx`, `viva.api.ts`, `platform.api.ts`, `vivaTypes.ts`, `vivaQueryKeys.ts`, `viva.css`.

## Explicit non-scope

- Browser tests → spec 128.

## Reuse first

- `.btn`, `.sm`, `.mut` and the icons from `react-icons/lu`. Only tokens from `DESIGN-SYSTEM.md`.

## Steps

1. Write the timeline model and its test.
2. Write the hook and the bar.
3. Put the play buttons on the lines.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/recordingModel.test.ts` passes: total time, seeking across pieces, and the pieces of one line. [unit]
- [x] `cd client && npm test` covers the bar and the line buttons with and without audio. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-17** — Built by Claude. The player logic is in `recordingPlayer.ts` without React, so it is tested with a fake audio element.
- The audio is asked for only after marking, when the last pieces have arrived.
- The client suite has 225 tests, 0 failures.
