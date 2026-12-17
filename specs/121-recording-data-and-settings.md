# Spec 121 — Recording table and settings

**Status:** Done
**Depends on:** 120
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/prisma/migrations/20261217000000_interview_recordings/migration.sql`, `server/tests/recordingSettings.test.ts`
**Reuses:** `server/prisma/schema.prisma`, `server/src/config/env.ts`

## Goal

There is a table for recorded pieces and two settings that control recording.

## Scope

- Table `InterviewRecording`: attempt, speaker (the existing message role), the transcript sequence it belongs to (empty for small phrases without a line), start in ms since the interview began, length in ms, bytes, MIME type, storage id (unique), uploaded time (empty until the file is stored), created time.
- Indexes for reading one attempt in order and for finding old rows. Rows go with their attempt.
- Settings `VIVA_RECORD_AUDIO` (false) and `VIVA_RECORDING_DAYS` (90, from 1 to 365).
- This spec may edit: `server/prisma/schema.prisma`, `server/src/config/env.ts`, `server/.env.example`.

## Explicit non-scope

- Writing rows → spec 123.
- Reading and deleting rows → spec 124.

## Reuse first

- The `boolean` and `numeric` helpers in `env.ts`.

## Steps

1. Write the migration as an addition only.
2. Add the settings and their test.

## Done when

- [x] `cd server && node --import tsx --test tests/recordingSettings.test.ts` passes: recording is off by default, 90 days by default, and a bad number is refused. [unit]
- [x] The migration only adds: no DROP and no ALTER of an existing column. [static]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-17** — Built by Claude. Additive migration and two settings. Compared with the schema on the local database: no difference.
- 2 new tests; the server suite has 686 tests, 0 failures.
