# Spec 23 — Backend wiring and old engine removal

**Status:** Done
**Depends on:** Spec 16, Spec 17, Spec 18, Spec 19, Spec 22
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/src/app.ts`, `server/src/jobs/worker.ts`, `server/src/config/env.ts`, `server/.env.example`, `docs/CURRENT_PIPELINE.md`, `server/tests/vivaWiring.test.ts`, `specs/inventory/23-backend-wiring-and-cleanup.md`
**Reuses:** `ARCHITECTURE.md#configuration`, `ARCHITECTURE.md#background-jobs`, `server/src/routes/vivaAssignment.route.ts`, `server/src/routes/teacherResults.route.ts`, `server/src/routes/attemptReport.route.ts`, `server/src/routes/studentViva.route.ts`, `server/src/viva/jobs/prepareAssignment.ts`, `server/src/viva/jobs/markAttemptJob.ts`, `server/src/viva/jobs/sweepAbandoned.ts`

## Goal

The new backend is reachable and running: routers mounted, queues and sweep registered, every new env var validated
and documented, and the old adaptive engine and its routes removed so there is one interview path.

## Scope

- `app.ts`: mount `vivaAssignment`, `teacherResults`, `attemptReport`, `studentViva` routers under `/api`; unmount the
  old assignment plan/review/publish, student attempt and result routes once deleted. Legacy CV mount unchanged.
- `worker.ts`: register `viva.prepare-assignment` and `viva.mark-attempt` handlers with retry/backoff; add
  `sweepAbandoned` to the tick; remove old evaluation/concept-analysis reconcilers that only served the old engine;
  keep outbox dispatch and asset deletion reconciliation.
- `env.ts` + `.env.example`: every var in `ARCHITECTURE.md#configuration` with defaults and validation (no values for
  secrets in the example).
- Delete old code nothing imports any more: `services/adaptive/*`, `assignmentBlueprint*.service.ts`,
  `conceptAnalysis*`, `conceptScoring*`, `attemptAnalysis*`, `assessmentPlan*`, old `websocket/assignment.socket.ts`,
  old controllers/routes for the removed endpoints and their tests. Before deleting each file, grep for importers; keep
  anything the legacy CV flow or kept services import, and list every kept file with the reason in the Log.
- `docs/CURRENT_PIPELINE.md`: rewrite to describe the new pipeline in one page, pointing at
  `docs/planning/pipeline-design.md`.
- `tests/vivaWiring.test.ts`: builds the app with fake services and asserts the new routes respond (401 without auth)
  and the old removed paths return 404.

## Explicit non-scope

- Client changes → specs 25–32. Database columns of the old engine stay (no destructive migration).

## Reuse first

- Existing mounting, middleware order and worker registration patterns in the same files; change, do not restructure.

## Steps

1. Mount and register. 2. Env. 3. Delete with importer checks; run typecheck after each group. 4. Docs. 5. Tests.

## Done when

- [x] `node --import tsx --test tests/vivaWiring.test.ts` passes: each new route answers 401 without a token; removed
      routes (`/api/assignments/:id/assessment-plan/generate`, `/api/student/assignments/:id/attempts`) return 404. [unit]
- [x] `npm test` (server) passes with 0 failures after deletions; count before and after in the Log. [unit]
- [x] `grep -r "services/adaptive" server/src` returns nothing. [static]
- [x] Every var in `ARCHITECTURE.md#configuration` appears in `env.ts` and `.env.example`. [static]
- [ ] `npm run test:integration` passes. [requires: PostgreSQL test database]
- [x] `specs/inventory/23-backend-wiring-and-cleanup.md` lists mounts, queues and deleted files. [static]
- [x] `npm run typecheck` passes with 0 errors. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Mounted the four Viva routers under `/api` and removed the previous assignment, student attempt,
  and result routers and retired engine code. Service factories stay in the existing routers. The Viva mounts
  precede classroom router auth so assignment creation authenticates once. The app starts its preparation queue
  sender only when enqueuing and closes that connection after sending. The worker owns queue creation and uses
  an exclusive queue keyed by assignment ID for preparation. Both Viva workers reuse the existing retry options.
- The 30-second tick runs the Viva abandonment and marking recovery sweep, asset reconciliation, and shared outbox
  dispatch with independent error logging. The dispatcher still routes historical evaluation outbox rows to
  `assignment-evaluation`. That queue has no handler and historical jobs age out under its retention policy.
- All 11 architecture settings appear in the environment schema and example. Provider adapters retain their
  existing environment reads and defaults. The ElevenLabs voice ID is optional at process startup and required
  by the TTS provider when used. `docs/CURRENT_PIPELINE.md` covers configuration and startup because there is
  no `server/README` and the root README is outside scope.
- Retained `controllers/assignment.controller.ts` for the PDF upload middleware imported by the Viva router.
  Retained `services/assignmentBlueprintPolicy.service.ts` because the shared `schemas/platform.schema.ts` still
  imports it. Retained `services/attemptReservation.service.ts`, `services/studentAttemptRecovery.service.ts`,
  `services/interviewPolicy.service.ts`, and `services/participantPolicy.service.ts` for Viva join, slot limits,
  and session deadlines. Retained `services/interviewTicket.service.ts` for the shared socket tickets,
  `services/elevenLabsRealtimeStt.service.ts` and `services/stt.service.ts` for Viva transcription, and
  `services/tts.service.ts` for the legacy CV socket. Kept `jobs/outboxDispatcher.ts` and
  `services/assetOperations.service.ts` for dispatch and storage cleanup. The retained reservation recovery
  can mark an expired Viva attempt abandoned before the worker sweeps it, which can bypass marking. Changing that
  shared service is outside this spec's write scope. Spec 22 also documents the inherited slot-window limit on resume.
- Deleted 36 retired files listed in the inventory. Preserved the remaining schema and provider unit checks in
  mixed test files. Removed retired endpoint and engine cases from the integration files, retaining classroom
  authorization and concurrent reservation coverage. The integration README still describes historical coverage.
- Baseline `npm test` passed 333 tests. After cleanup, all **4 focused tests** and **283 server unit tests** passed
  with zero failures and zero skips. The focused HTTP checks cover 14 protected Viva endpoints and seven retired
  endpoints. Server typecheck passed after each deletion group and after build. Standalone typecheck of the focused
  and retained integration files and the server build passed. The server is the only package touched and has no
  lint script. The source grep returned no adaptive engine imports.
- Deferred: needs PostgreSQL test database for `npm run test:integration`. GitHub issue and PR steps were skipped
  because the repository has no remote.
