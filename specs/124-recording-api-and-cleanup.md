# Spec 124 — Recording API and automatic deletion

**Status:** Done
**Depends on:** 121
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/viva/recording/recordingAccess.ts`, `server/src/viva/recording/recordingCleanup.ts`, `server/tests/vivaRecordingApi.test.ts`, `server/tests/vivaRecordingCleanup.test.ts`
**Reuses:** `server/src/viva/results/teacherActions.ts`, `server/src/routes/attemptReport.route.ts`

## Goal

The teacher who owns the course can list and fetch an interview's audio, and old audio deletes itself.

## Scope

- `GET /viva-attempts/:attemptId/recording` returns the stored pieces in order and the day they will be deleted.
- `GET /viva-attempts/:attemptId/recording/:pieceId` returns the sound itself, never cached by shared caches. A piece of another attempt is not found.
- The worker deletes pieces older than the setting, file first and row second, a few at a time.
- A database without the table gives an empty list and nothing to delete, so one code version runs on both databases.
- This spec may edit: `teacherActions.ts`, `attemptReport.controller.ts`, `attemptReport.route.ts`, `dto.ts`, `jobs/worker.ts`, `tests/vivaWiring.test.ts`.

## Explicit non-scope

- The player → spec 125.

## Reuse first

- The owner check in `teacherActions.ts`. Do not write a second one.

## Steps

1. Write the reads and the cleanup with injected database and storage.
2. Mount the routes and the sweep.
3. Test both.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaRecordingApi.test.ts` passes: the owner gets the list and the sound; students, other teachers and wrong ids do not. [unit]
- [x] `cd server && node --import tsx --test tests/vivaRecordingCleanup.test.ts` passes: only old pieces go, and a failed file deletion keeps its row. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-17** — Built by Claude. Two endpoints behind the report's owner check, and a worker sweep of 20 pieces at a time.
- 8 new tests. A database without the table gives an empty list and nothing to delete.
- The private download in `preparedAudio.default.ts` moved to `cloudinary.service.ts`, so both use one function.
