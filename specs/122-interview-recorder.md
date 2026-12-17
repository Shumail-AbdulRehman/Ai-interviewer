# Spec 122 — Interview recorder

**Status:** Done
**Depends on:** 120
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/viva/recording/recorder.ts`, `server/src/viva/recording/speechWav.ts`, `server/tests/vivaRecorder.test.ts`
**Reuses:** `server/src/utils/wav.ts`

## Goal

A small module collects what both speakers said, cuts it into pieces and hands each piece to a store in the background.

## Scope

- Student sound is kept per answer. When the examiner speaks in the middle of an answer, the next words start a new piece, so playing in order sounds like the interview did.
- A piece is at most 4 minutes, because the storage service limits the size of one file.
- Sound above 16 kHz is brought down to 16 kHz.
- Examiner sound is read from the frames already sent to the browser. A clip that was cut off before its end is left out.
- Only the first playing of a question belongs to its transcript line. A repeat is a piece without a line.
- One upload at a time per interview, three tries each, and a limit on waiting bytes. Above it, pieces are dropped and logged.
- No method throws or waits on storage.

## Explicit non-scope

- Calling it from the live session and real storage → spec 123.

## Reuse first

- `pcm16ToWav` writes the WAV header.

## Steps

1. Write the sound conversion and the recorder with injected store, clock and waiting.
2. Write the test.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaRecorder.test.ts` passes: pieces, order, lines, repeats, cut-off clips, long answers, 48 kHz input, retries, a full queue and a broken store. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-17** — Built by Claude. `recorder.ts` and `speechWav.ts` with 9 tests: order, lines, repeats, cut-off clips, long answers, 48 kHz sound, retries, a full queue.
