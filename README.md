# AI Interviewer

A classroom oral-assessment / viva application. Teachers approve classroom members, upload assignment PDFs, review AI-generated objectives, and publish interview deadlines. Students complete a voice interview without uploading a solution. A background evaluator scores each objective; backend code calculates the overall 0–100 score. Students see feedback; teachers see evidence and the transcript.

## Requirements

- Node.js 22.12 or newer and npm.
- PostgreSQL, Supabase authentication, private Cloudinary assignment storage.
- OpenAI credentials for assessment planning, semantic interviewing, TTS and final evaluation; an ElevenLabs key for realtime assignment-interview STT.

Preserve existing `.env` files. For a new environment, start from `server/.env.example` and `client/.env.example`. `DATABASE_URL` serves the app; Prisma migrations use `DIRECT_URL`; the worker can use `QUEUE_DATABASE_URL`. `TEST_DATABASE_URL` must be a disposable isolated database. Never use the application database for integration tests.

`ASSIGNMENT_INTERVIEWS_ENABLED` controls new starts and remains false by default. `ENABLE_LEGACY_CV` separately controls the historical CV product and is false by default. Assignment interviews now require `ELEVENLABS_API_KEY` on the backend.

## Install and run

Install dependencies and generate Prisma:

```bash
cd server
npm install
npm run db:generate
```

Apply migrations only after following the existing-database procedure below. Then run the API, worker and frontend in separate terminals:

```bash
cd server
npm run dev
```

```bash
cd server
npm run worker:dev
```

```bash
cd client
npm install
npm run dev
```

Vite serves `http://localhost:5173` and proxies `/api` and `/ws`. Production must use HTTPS for microphone access, proxy WebSocket upgrades to `/ws/interview`, and set `CLIENT_ORIGINS`. `VITE_API_URL` and `VITE_INTERVIEW_WS_URL` support separately hosted endpoints.

### Try it without the live database

This runs PostgreSQL on this computer only, with its data in `server/.local-db`. `.env` is not changed, and recording is on. Use one terminal for each:

```bash
cd server && npm run db:local      # starts the database and applies the migrations
cd server && npm run dev:local     # the API
cd server && npm run worker:local  # the worker
cd client && npm run dev -- --port 5174
```

Sign in with the usual accounts. Courses start empty, because nothing is copied from the live database. Speech, AI and file storage are the real services, so interviews use their credits.

## Interview recordings

With `VIVA_RECORD_AUDIO=true`, each answer and each examiner line is stored as its own private Cloudinary file, and the `InterviewRecording` table joins it to the transcript line. The teacher of the course plays the whole interview or one line in the student report. The sound always passes through the API, which checks access. Students read before starting that they are recorded. The worker deletes the files after `VIVA_RECORDING_DAYS` (90), also when recording has been turned off since. Apply migration `20261217000000_interview_recordings` before turning it on. Interviews from before have no audio.

## Existing database upgrade

The viva upgrade and adaptive assessment migrations are:

1. `20260925000000_viva_live_attempt_guard`
2. `20260926000000_viva_assessment_plan`
3. `20260926001000_archive_solution_system`
4. `20260930000000_adaptive_assessment_plan`

The guard runs before the viva schema change on databases still awaiting the upgrade. The viva migrations archive old assignments and solution records/metadata, then remove obsolete active tables/fields. The adaptive migration adds planner and question metadata. Historical records are retained in `viva_archive."LegacyRecord"` (outside the active Prisma schema, with PUBLIC access revoked); remote files are not deleted. This is a breaking schema/application upgrade: do not run old API/worker code against the new schema.

**Back up the intended database and rehearse on a staging clone.** Disable new starts, allow current interviews to finish, and cancel/expire remaining reservations through normal mechanisms. The migration guard rejects `CREATED`, `IN_PROGRESS` or `COMPLETING` attempts. Stop API and worker processes while applying the upgrade; do not bypass the guard by deleting attempts.

If the two viva migrations were already applied before the guard migration was introduced, the guard is no longer a prerequisite for that completed upgrade. Verify both viva migrations are recorded as finished, then use `npx prisma migrate resolve --applied 20260925000000_viva_live_attempt_guard` if the guard blocks on an old reserved attempt. This records the guard without altering interview history; then deploy the adaptive migration normally.

```bash
cd server
npx prisma migrate status
npm run db:deploy
npm run db:generate
npx prisma migrate status
npm run build
```

Build/deploy the matching client and restart the API and worker. Review converted draft plans again. Incompatible old published plans need a new assignment; conversion does not invent missing educational content. Confirm staging auth, voice, results and retake flows before reopening starts.

These migrations have been applied only to isolated local `viva_test` on `127.0.0.1:55438` during this refactor. All 16 migrations applied there and schema comparison reported no drift. **No remote database migration is claimed.** Check the actual intended environment's status before deployment.

## Checks

```bash
cd server
npm run typecheck
npm run build
npm test
npm run db:test:deploy
npm run test:integration
npx prisma validate
```

The test migration/integration commands require an isolated `TEST_DATABASE_URL`; see the test harness guards.

```bash
cd client
npm run build
npm run lint
npm test
npm run test:workflow
npm run test:ui
npm run test:a11y
```

Mocked providers and fixture browsers do not verify real Urdu/English recognition, pronunciation, microphone hardware or Cloudinary. See [implementation status](IMPLEMENTATION_STATUS.md) and [the implementation report](docs/VIVA_REFACTOR_REPORT.md).

## Timing

The live interview is hands-free. The browser sends the microphone's PCM to the backend, which forwards it over one ElevenLabs realtime connection per interview. The server decides when an answer is over from new words and the provider's turn probability (`VIVA_WAIT_*`), and the student presses nothing. One streamed call to `VIVA_LIVE_MODEL` (default `gpt-6-luna`) judges the answer, writes the next question and updates what the student has shown; if it fails, a follow-up recorded when the assignment was published is asked instead. If realtime transcription drops, the server reconnects with the current answer's audio, and after several failed tries, or at once when the ElevenLabs credits have run out, it ends the interview with an error. There is no paid fallback. `OPENAI_EVALUATION_MODEL` marks the finished interview. The backend keeps `ELEVENLABS_API_KEY` private and stores audio only when `VIVA_RECORD_AUDIO=true` (see [Interview recordings](#interview-recordings)). Urdu is the primary transcription language, with English for code switching (`ELEVENLABS_STT_LANGUAGE`). The ElevenLabs account's concurrent-request limit also limits how many interviews can run at once, because each one holds a connection. The older OpenAI batch STT service also remains for legacy CV flows.

Answers that the provider writes in Hindi or Urdu script are shown to the student and the teacher in Roman Urdu, with common technical words in English (`server/src/viva/live/hindiEnglishWords.ts`). The original transcript is stored and used for marking.

## Documentation

- [Product rules](PRODUCT.md)
- [Implemented flow and source audit](PROJECT_FLOW_AND_IMPLEMENTATION_AUDIT.md)
- [Current project context](PROJECT_CONTEXT.md)
- [Visual and interaction design](DESIGN.md)
- [Implementation and release checklist](IMPLEMENTATION_PLAN.md)
- [Implementation report](docs/VIVA_REFACTOR_REPORT.md)
- [Historical documents](docs/archive/)
