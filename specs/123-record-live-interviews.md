# Spec 123 — Record live interviews

**Status:** Done
**Depends on:** 121, 122
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/viva/recording/recordingStore.ts`, `server/src/viva/recording/recordingStore.default.ts`, `server/tests/vivaSessionRecording.test.ts`, `server/tests/vivaRecordingStore.test.ts`
**Reuses:** `server/src/viva/recording/recorder.ts` (spec 122), `server/src/services/cloudinary.service.ts`, `server/tests/vivaSessionHarness.ts`

## Goal

With recording on, every live interview leaves its audio behind, joined to the transcript.

## Scope

- The row is written before the upload, so no file can exist without a row that will delete it later.
- The session tells the recorder which transcript line an answer, a question, the greeting and the closing belong to.
- An answer that is thrown away after a lost connection is not kept, because its question is asked again.
- This spec may edit: `server/src/viva/live/session.ts`, `server/src/viva/live/session.default.ts`.

## Explicit non-scope

- The teacher's side → spec 124.
- The notice for students → spec 126.

## Reuse first

- The private upload in `cloudinary.service.ts`. The frames already pass through one `send` function.

## Steps

1. Write the store.
2. Add the recorder to the session as an optional part.
3. Test with the session harness.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaSessionRecording.test.ts tests/vivaRecordingStore.test.ts` passes: every answer and question has its own audio and line, and a session without a recorder behaves as before. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-17** — Built by Claude. The session marks the lines; `session.default.ts` passes every sent frame to the recorder only when recording is on.
- 6 new tests. With real storage and stand-in speech, a whole run stored the greeting, two questions and an answer on lines 1 to 4.
