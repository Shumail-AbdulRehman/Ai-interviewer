# Spec 19 — Prepare-assignment job

**Status:** Done
**Depends on:** Spec 08, Spec 14, Spec 15
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/src/viva/jobs/prepareAssignment.ts`, `server/src/viva/jobs/prepareAssignment.default.ts`, `server/tests/vivaPrepareAssignment.test.ts`, `specs/inventory/19-prepare-assignment-job.md`
**Reuses:** `server/src/viva/guide/generateTopicGuide.ts`, `server/src/viva/guide/pdfSections.ts`, `server/src/viva/schedule/scheduleStudents.ts`, `server/src/viva/audio/preparedAudio.ts`, `server/src/viva/queues.ts`, `INVENTORY.md#pdf-text`, `INVENTORY.md#private-storage`

## Goal

After the teacher presses "Prepare and publish", one background job reads the PDF, builds the topic guide, makes the
fixed audio, schedules every student and publishes, resuming from the last finished step after any failure.

## Scope

- Handler for `viva.prepare-assignment {assignmentId}`. Steps in order, each persisting `prepareStep` before it starts
  and skipped when its output already exists:
  1. `READ_PDF`: download the stored PDF, extract per-page text, build sections.
  2. `BUILD_GUIDE`: `generateTopicGuide`; save `topicGuide`, `guideVersion` (+1), `guideModel`, `guidePromptVersion`.
  3. `MAKE_AUDIO`: `ensureGlobalPhrases` + `prepareAssignmentAudio` for the guide's opening questions.
  4. `SCHEDULE`: `scheduleStudents` (idempotent).
  5. `PUBLISH`: set assignment `status PUBLISHED`, `publishedAt`, `prepareStatus READY`, `prepareStep DONE` in one write.
- Failure: increment `prepareAttempts`; on attempts < 3 rethrow so pg-boss retries with backoff (30 s, 2 min); at 3 set
  `prepareStatus FAILED` and `prepareError` {code, message safe for the teacher}: `PDF_NO_TEXT`, `GUIDE_INVALID`,
  `TTS_FAILED`, `NOT_ENOUGH_TIME`, `UNKNOWN`. `NOT_ENOUGH_TIME` and `PDF_NO_TEXT` fail at once (not retryable).
- Concurrency guard: the handler exits if the assignment is not `PREPARING` (a duplicate job is harmless).
- Logs one structured line per step with duration (no PDF text).

## Explicit non-scope

- Registering the queue in the worker → spec 23. The HTTP trigger and status mapping → spec 15.

## Reuse first

- Every step calls the module listed in Reuses; this spec adds orchestration only. pg-boss retry options follow the
  existing `EVALUATION_QUEUE` registration in `server/src/jobs/worker.ts` (read, do not edit).

## Steps

1. Handler with injected step functions, `db`, `now`, logger. 2. Tests with fakes for each branch.

## Done when

- [x] `node --import tsx --test tests/vivaPrepareAssignment.test.ts` passes: a fresh run calls the 5 steps in order and
      ends `READY`/`PUBLISHED`; a run resumed at `MAKE_AUDIO` does not call the guide generator again; a guide failure on
      attempt 1 rethrows, on attempt 3 sets `FAILED` with `GUIDE_INVALID`; `NOT_ENOUGH_TIME` fails immediately; a job for
      an assignment that is already `READY` does nothing. [unit]
- [x] `npm test` (server) passes with 0 failures; count in the Log. [unit]
- [x] `specs/inventory/19-prepare-assignment-job.md` lists the handler and error codes. [static]
- [x] `npm run typecheck` passes with 0 errors. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Added the injectable preparation handler and production dependencies. The handler validates its
  payload, checkpoints all five steps, publishes in one guarded write, logs one duration per executed step, and stores
  safe teacher-facing errors. It suppresses concurrent deliveries in one handler instance and guards writes by
  assignment version, status, step, and failure count.
  - Spec 08's shared extractor returns flattened text. The production adapter uses the installed PDFParse page output
    and reuses spec 08's section splitter so guide citations retain page numbers. The database has no persisted
    page-section output, so a guide-stage retry reads the PDF again until a guide is saved. Audio and scheduling reuse
    their existing idempotent writes, and the PUBLISH checkpoint skips them.
  - The installed pg-boss backoff uses jitter. The exported options allow two retries with delays of 30–60 seconds
    and 60–120 seconds. Spec 23 owns queue registration and can use an assignment-keyed exclusive queue to prevent
    multiple workers from processing the same assignment.
  - All 11 focused tests and all 295 server unit tests passed with zero failures or skips. Server typecheck, focused
    test typecheck, and build passed. The server has no lint script. No checks in this spec are tagged for deferral.
    GitHub steps were skipped because the repository has no remote.
