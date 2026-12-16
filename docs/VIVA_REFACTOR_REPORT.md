# Viva refactor implementation report

Date: 2026-09-26. This report describes the existing-project refactor, not a rebuild. Final verification entries are updated from actual tool output; an explicitly pending check is not a pass.

## 1. Product changes

The active path is classroom → approved member → assignment PDF and objectives → adaptive oral interview → transcript → objective scores → final score. Students no longer prepare or upload a solution. Teachers retain classroom management, objective editing, publication, results and explicit retakes.

## 2. Preserved systems

Supabase authentication, bearer verification, roles, classroom authorization/membership, join requests, assignment participants/access grants, revision snapshots, preflight/speaker test, PCM/WAV, STT/TTS transport, message persistence, playback acknowledgements, microphone gating, ticket hashing/expiry/single use, allowance consumption, socket IDs/epochs/leases, reconnect/recovery, completion transactions, evaluation outbox/pg-boss/retries, audit records and private teacher PDF storage remain.

## 3. Removed solution functionality

Removed active student solution upload/edit/submit/download routes and UI, repository URLs, PDF/DOCX/source/ZIP extraction for student files, solution validation/versioning/locking and snapshot prerequisites. Generic assignment assets and their reliable operations remain. Obsolete archive extraction dependencies (`yauzl`, `yazl` and their type packages) were removed. Raw interview audio remains non-persistent.

## 4. Database and historical data

Viva migrations:

- `20260925000000_viva_live_attempt_guard`: reject reserved, active, or completing interviews before the schema upgrade.
- `20260926000000_viva_assessment_plan`: historical assignment archive, new plan/review fields and objective-content conversion.
- `20260926001000_archive_solution_system`: archive submissions, solution asset/operation metadata, participant policy and attempt submission context before dropping obsolete active tables/fields/types.

Archive records live in `viva_archive."LegacyRecord"`, outside the active Prisma schema, with PUBLIC access revoked. The database owner/deployment role may still access them; this is not a claim of isolation from all app credentials. No remote cloud files are deleted. There is no new archive-browsing UI.

Old content is preserved without inventing expected knowledge. Compatible converted published plans remain usable; incompatible published plans require a new assignment. Drafts require a fresh review. Historical result/snapshot handling does not fabricate numeric scores for old qualitative results.

## 5. Backend/API changes

Assignment plan generation/review routes replace the previous heavy blueprint workflow. Publication checks valid plan, future start deadline, PDF/extracted text, valid durations and approved membership. Reservation and activation no longer query or lock solutions. Version 2 frozen context contains only assignment/interview data. Student result access is owner-authorized and teacher result access is classroom-authorized. Transcript and internal provider data remain out of student result projections.

## 6. Frontend changes

Teacher editor now focuses on assignment details, private PDF, deadline/durations and objective title/description/expected knowledge. Student pages lead directly to preflight, start/resume or results. Added student score/breakdown/feedback page. Teacher review shows overall/objective scores, reasons, evidence links, Q/A and transcript. Existing classroom layout and academic tokens remain; solution routes/components and stale copy are removed.

## 7. Interview AI

Structured semantic analysis replaces answer-length heuristics. It uses the current question/objective, expected knowledge, assignment context, recent Q/A and progress. Saved navigation analysis is tied to student sequence/objective. The server selects legal actions/objectives, limits consecutive probes to three and revisits weaker objectives. Questions receive up to six recent Q/A turns. Exact repeated output is rejected. Invalid/unavailable analysis remains unknown; no live analysis becomes an authoritative grade.

Early completion requires semantic evidence across objectives and a minimum of `max(1, targetDuration-2)` minutes. Maximum duration wins. Bilingual objective-grounded fallback questions and closing remain available after provider failure.

## 8. STT/TTS language policy

Removed the fixed Urdu transcription language parameter. Prompt context supports Urdu, English and code-switching while preserving technical English. TTS retains complete MP3 synthesis and conversational Pakistani Urdu with natural English terms. Interview/evaluator prompts explicitly exclude fluency, accent, pronunciation, grammar, confidence, hesitation and code-switching from scoring. These instructions and request handling are tested with mocked transport; actual recognition/pronunciation quality is not established.

## 9. Scoring

The final evaluator receives frozen title, instructions, bounded PDF material, plan and complete numbered transcript. Each expected objective appears once with score 0–4, concise reason and student evidence references. Local validation rejects foreign/missing/duplicate objectives, invalid scores, missing/interviewer evidence and unsupported positive scores. A zero without evidence needs an explicit explanation. The backend calculates equal-weight `round(sum/(count*4)*100)` and rejects model-supplied overall scores.

## 10. Deadline and retakes

The due date is the latest **activation** time; starts at/after it fail. Reservations do not extend it. Once activated, a student receives the normal maximum session duration even when it extends past dueAt. Socket/recovery/reconciliation share an independent finishBy and 30-second finalization grace. Explicit retake grants can reopen access for that student after the original deadline, preserving prior attempts.

## 11. Tests

Added/updated tests cover plan bounds and input context; semantic navigation and persistence; short-correct and long-incorrect responses; no-knowledge/partial/contradiction handling; three-probe limits; memory bounds; provider-output repair; repeated question rejection/fallback; objective/evidence/score validation; deterministic percentages; STT/TTS request language policy; deadline/retake eligibility; authorization and isolated database lifecycle/worker processing; frontend direct-interview/results paths.

Thirteen labelled AI fixtures include short correct, long incorrect, partial, unknown, contradictory, corrected, mixed-language, Urdu, English, off-topic, alternative explanations, memorized-but-weak application, and implementation-with-weak-complexity examples. They validate local contracts, not measured model accuracy.

## 12. Commands and observed results

Commands below are the repository commands invoked during the refactor. Environment URLs/credentials are intentionally omitted. Database commands used an isolated local database, never a remote application database.

| Directory | Command | Observed result |
|---|---|---|
| `server` | `npm run typecheck` | Passed |
| `server` | `npm run build` | Passed (includes Prisma generation) |
| `server` | `npm test` | 63 unit tests passed at consolidated backend checkpoint |
| `server` | `npm run test:integration` | 13 tests passed against isolated local PostgreSQL |
| `server` | `npm run db:test:deploy` | All 16 migrations applied on fresh local test DB |
| `server` | `npx prisma validate` | Passed |
| `server` | `npx prisma generate` | Passed standalone and through build |
| `server` | `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` | Local migrated schema comparison reported no drift |
| `server` | `npm uninstall yauzl yazl @types/yauzl @types/yazl` | Passed; package audit reported 4 existing high vulnerabilities; unrelated broad dependency upgrades not performed |
| `server` | `node --import tsx --test tests/assignmentBlueprintPolicy.test.ts tests/assignmentInterviewer.test.ts tests/evaluationValidation.test.ts` | 26 targeted tests passed |
| `server` | `node --import tsx --test tests/languagePolicy.test.ts` | 2 mocked language contract tests passed |
| `server` | `node --import tsx --test tests/aiProviderContracts.test.ts` | 5 injected provider-path tests passed |
| `client` | `npm run build` | Passed |
| `client` | `npm test` | 14 unit tests passed |
| `client` | `npm run lint` | Passed (exit 0; existing warnings) |
| `client` | `npm run test:workflow` | 15 workflow tests passed |
| `client` | `npm run test:a11y` | 6 accessibility tests passed |
| `client` | `npm run test:ui` | 14 visual comparison tests passed |

Seeded historical upgrade rehearsal passed in a newly created isolated local database. The guarded script applied all 14 legacy migrations, seeded historical records, then applied both viva migrations. It verified all three live-status guards, six archive categories, exact objective conversion, preserved assignment material/snapshot/transcript/evaluation, removal of obsolete tables/fields and suppression of legacy deletion jobs. No remote files were deleted.

Executed from `server`:

```sh
MIGRATION_TEST_DATABASE_URL=postgresql://shumail@127.0.0.1:55438/viva_migration_test npx tsx scripts/rehearseVivaMigration.ts
```

The script refuses existing databases and nonlocal targets. No Git repository is present in this workspace, so no commit or Git diff validation is claimed.

## 13. Deployment migrations still required

**No remote database was changed.** Fresh migrations were exercised only on disposable `viva_test` at `127.0.0.1:55438`.

For the intended deployment: back up; rehearse against a staging copy; disable new starts; drain active interviews and reservations through normal mechanisms; stop API and worker. Then from `server` run:

```bash
npx prisma migrate status
npm run db:deploy
npm run db:generate
npm run build
npx prisma migrate status
```

The guard deliberately rejects `CREATED`, `IN_PROGRESS`, `COMPLETING` attempts. Do not bypass it by deleting history. Deploy matching frontend/server/worker together, inspect converted assignments, verify staging end-to-end and then reopen starts. Old application code is incompatible with the dropped schema.

## 14. Configuration

No new required variables. Existing `ASSIGNMENT_INTERVIEWS_ENABLED` remains false by default. Keep Supabase/Cloudinary/OpenAI, database/queue URLs, frontend endpoints and allowed origins configured. `TEST_DATABASE_URL` is only for disposable integration targets. `INTERVIEW_TIMING_LOGS` remains available. Do not copy local test credentials into production.

## 15. Unverified limitations

- No real microphone/speaker, Urdu-English STT/TTS or Cloudinary private-storage round trip is claimed.
- No remote deployment, production-data upgrade or production runtime state is claimed.
- Structural evidence validation does not prove educational correctness or model fairness.
- Complete-turn sequential audio/model calls still introduce latency; neural VAD, streaming and barge-in remain outside scope.
- PDF/context truncation remains; scanned PDFs have no OCR.
- Unpersisted in-flight audio may be lost on disconnect.
- Existing npm audit vulnerabilities require a separate dependency review; no blanket audit fix was applied.

## 16. Important files

- [`server/prisma/schema.prisma`](../server/prisma/schema.prisma) and the two viva migrations.
- [`assignment.controller.ts`](../server/src/controllers/assignment.controller.ts), [`student.controller.ts`](../server/src/controllers/student.controller.ts), [`studentAttempt.controller.ts`](../server/src/controllers/studentAttempt.controller.ts), [`result.controller.ts`](../server/src/controllers/result.controller.ts).
- [`assignmentBlueprintPolicy.service.ts`](../server/src/services/assignmentBlueprintPolicy.service.ts), [`assignmentBlueprint.service.ts`](../server/src/services/assignmentBlueprint.service.ts), [`assignmentInterviewer.service.ts`](../server/src/services/assignmentInterviewer.service.ts).
- [`interviewPolicy.service.ts`](../server/src/services/interviewPolicy.service.ts), [`attemptReservation.service.ts`](../server/src/services/attemptReservation.service.ts), [`attemptActivation.service.ts`](../server/src/services/attemptActivation.service.ts), [`assignment.socket.ts`](../server/src/websocket/assignment.socket.ts).
- [`evaluation.service.ts`](../server/src/services/evaluation.service.ts), [`evaluation.schema.ts`](../server/src/schemas/evaluation.schema.ts), [`evaluation.worker.ts`](../server/src/jobs/evaluation.worker.ts), [`attemptReconciliation.ts`](../server/src/jobs/attemptReconciliation.ts).
- [`stt.service.ts`](../server/src/services/stt.service.ts), [`tts.service.ts`](../server/src/services/tts.service.ts).
- [`AssignmentEditor.tsx`](../client/src/pages/teacher/AssignmentEditor.tsx), [`AssignmentResults.tsx`](../client/src/pages/teacher/AssignmentResults.tsx), [`AttemptDetail.tsx`](../client/src/pages/teacher/AttemptDetail.tsx), [`AssignmentDetail.tsx`](../client/src/pages/student/AssignmentDetail.tsx), [`Interview.tsx`](../client/src/pages/student/Interview.tsx), [`Result.tsx`](../client/src/pages/student/Result.tsx), [`main.tsx`](../client/src/main.tsx).
- [`oralAssessment.ts`](../server/tests/fixtures/oralAssessment.ts), [`aiProviderContracts.test.ts`](../server/tests/aiProviderContracts.test.ts), [`languagePolicy.test.ts`](../server/tests/languagePolicy.test.ts) and updated unit/integration/browser tests.

The former root product/context/design/implementation documents are archived under `docs/archive/*_2026-09-26_pre_viva.md` and explicitly marked historical.

## Live evaluation follow-up — 2026-09-26

A real completed interview remained QUEUED because the separate evaluation worker was not running. Starting it exposed an invalid recovery relation filter: `outboxEvents` belongs to the attempt, not the evaluation. Corrected `server/src/jobs/reconciliation.ts` and added a real-database regression test for redispatch of stranded events. Typecheck and all 14 integration tests passed. The worker dispatched the saved interview and it entered PROCESSING. Run `npm run worker:dev` alongside the development API; production requires `npm run worker:start` as a persistent separate process.

The live evaluation subsequently reached READY with zero retries and no failure code (2026-09-26 14:52:21 UTC), verifying the real evaluator path for this interview. This does not independently verify microphone/STT/TTS quality.
