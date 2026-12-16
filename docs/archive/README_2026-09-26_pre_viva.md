> HISTORICAL ARCHIVE — superseded by the oral-assessment refactor on 2026-09-26. This file describes the previous product, not current requirements. Original relative links were written for the repository root.

# AI Interviewer

AI Interviewer is a classroom application for assignment based oral interviews. Teachers create classrooms, review join requests, publish assignments and review transcripts and evaluations. Students submit a private solution, then complete a voice interview when the teacher's access window is open.

The application is in active development. Assignment interviews are controlled by `ASSIGNMENT_INTERVIEWS_ENABLED` and remain **off by default**. The old CV interview is controlled separately by `ENABLE_LEGACY_CV` and is also off by default. See [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) for current verification and release limits.

## Requirements

- Node.js 22.12 or newer and npm
- PostgreSQL compatible with the Prisma schema
- Supabase project for user authentication
- Cloudinary account for private assignment and solution files
- OpenAI API key for the interview and evaluation providers

Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env` only if those files do not already exist. Preserve existing secret values. `DATABASE_URL` is used by the application, `DIRECT_URL` by migrations, and `QUEUE_DATABASE_URL` by the evaluation worker when configured. `TEST_DATABASE_URL` must point to an isolated disposable database; never use the application database as a test target.

## Install and run

```bash
cd server
npm install
npm run db:generate
npm run db:deploy
npm run dev
```

In separate terminals:

```bash
cd server
npm run worker:dev
```

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` and `/ws` to the local server. In deployment, serve the browser over HTTPS, proxy WebSocket upgrades to `/ws/interview`, and configure `CLIENT_ORIGINS` to the actual browser origins. The browser needs a secure context for microphone access. `VITE_API_URL` and `VITE_INTERVIEW_WS_URL` are optional explicit endpoints when the frontend is hosted separately.

### Existing database migrations

Six project migrations are currently present under `server/prisma/migrations/`:

1. `20260924000000_role_onboarding`
2. `20260924001000_assignment_review`
3. `20260924002000_attempt_lifecycle`
4. `20260924003000_live_attempt_constraints`
5. `20260924004000_asset_operations`
6. `20260924005000_canonical_assignment_blueprint`

As of the latest read-only check on 2026-09-24, the first five are applied on the configured Supabase database and **the canonical blueprint migration is pending**. A different environment may have a different migration state. Rehearse the pending JSON conversion on an isolated clone or staging database, back up the intended database, and inspect status before deployment:

```bash
cd server
npx prisma migrate status
npm run db:repair-attempts:dry-run
npm run db:deploy
npx prisma migrate status
```

The live attempt constraints migration adds a partial unique index and can reject existing duplicate placeholder rows. If the dry run reports candidates, review them before using `npm run db:repair-attempts:apply` against the intended database, then rerun `npm run db:deploy`. The canonical blueprint migration converts eligible legacy assignment JSON. Inspect the resulting published assignments in staging before enabling new interviews. `db:deploy` uses the migration connection from `prisma.config.ts` and `DIRECT_URL`.

## Checks

```bash
cd server
npm run typecheck
npm run build
npm test
```

```bash
cd client
npm run build
npm run lint
npm test
```

Unit and fake provider tests do not replace database backed HTTP/WebSocket tests. Before enabling assignment interviews, run the acceptance matrix in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) §13 against an isolated migrated database, test the private Cloudinary round trip, and verify the worker dispatches and completes an evaluation. Keep the assignment flag off when those checks are unavailable.

To diagnose slow assignment interview turns, set `INTERVIEW_TIMING_LOGS=true` on the server and restart it. Each turn logs durations for `transcription`, `question_generation`, and `speech_synthesis` without logging the student's words. The browser also waits for 1.5 seconds of silence before submitting an answer; the student can press **Finish answer** to submit immediately. The first question skips transcription but still needs generation and speech synthesis.

## Deployment order

1. Deploy migrations on a rehearsed database with the assignment flag off.
2. Deploy the API and evaluation worker, then confirm database and queue readiness.
3. Deploy the client and verify teacher and student paths with synthetic accounts.
4. Enable assignment interviews in staging and run the full voice, recovery, evaluation and cross account checks.
5. Enable actual user starts through the normal release process.

If a deployment must be rolled back, disable new starts while keeping status, resume and worker processing available for existing attempts. Do not drop additive tables or pending outbox rows.

## Project documents

- [PROJECT_FLOW_AND_IMPLEMENTATION_AUDIT.md](PROJECT_FLOW_AND_IMPLEMENTATION_AUDIT.md): source-based explanation of rubric generation, interviews, audio, evaluation, and implementation gaps (2026-09-26).
- [UI_REDESIGN_IMPLEMENTATION_PLAN.md](UI_REDESIGN_IMPLEMENTATION_PLAN.md): current UI redesign handoff for GPT-6 Sol, with task sequence and acceptance scenarios.
- [PRODUCT.md](PRODUCT.md): product rules and decisions
- [DESIGN.md](DESIGN.md): visual and interaction specification
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md): contracts, tasks, acceptance matrix and rollout
- [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md): current work and verification limits
