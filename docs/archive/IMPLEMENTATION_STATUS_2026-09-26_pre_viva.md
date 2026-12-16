> HISTORICAL ARCHIVE — superseded by the oral-assessment refactor on 2026-09-26. This file describes the previous product, not current requirements. Original relative links were written for the repository root.

# Implementation status — 2026-09-24

UI redesign planning update: [UI_REDESIGN_IMPLEMENTATION_PLAN.md](UI_REDESIGN_IMPLEMENTATION_PLAN.md) and the replacement [DESIGN.md](DESIGN.md) specify a new academic workspace direction. This is a handoff for future implementation; the existing application screens have not been redesigned by this planning pass. The code/test status below refers to the preceding implementation.

The ten-phase plan is substantially implemented in code but **not release ready**. The current estimate is about **80% complete** when database, storage, browser, accessibility, and deployment verification are counted. `ASSIGNMENT_INTERVIEWS_ENABLED` remains false by default. New starts are blocked when the flag is off; existing active attempts can still resume and finish.

## Implemented

- Canonical account roles and onboarding, classroom access checks, join requests, roster actions, safe student DTOs, derived participant status, retake and primary-attempt controls.
- Responsive role-based shell and teacher/student assignment, roster, submission, results and review screens. Authentication paths and the five-step assignment editor are mounted. The dashboard uses scannable classroom rows, the mobile menu has keyboard handling, and Arabic glyphs use a bundled font fallback.
- Revision-checked assignment drafts, a canonical objective/rubric/evidence blueprint editor, rubric review, atomic publication, timezone-aware schedules, private PDF uploads, bounded PDF/source/archive extraction, solution versioning, conditional submission locking.
- Attempt reservation, one-use tickets, activation snapshots, epoch-fenced WebSocket messages, answer transcription, objective-based questions, PCM limits, audio playback acknowledgement, deadline closure and resume replay.
- Transactional completion/evaluation outbox, worker, evidence validation, retry endpoint, expired attempt/evaluation reconciliation, process-local admission limits, safe request IDs and graceful socket shutdown.
- Durable asset operations for staged uploads and retryable private deletion; teacher material download and draft removal endpoints.

## Verified locally

- Server Prisma schema validation, TypeScript/production build, **35 server tests**.
- Client production build, lint command (warnings only), and **11 client tests**.
- A guarded database integration harness exists, but skips when `TEST_DATABASE_URL` is unset. It has not been run in this workspace.
- Fake-provider protocol tests cover playback acknowledgement, one-answer persistence, deadline edge cases and objective progress. These are not a full database/browser interview.
- Assignment question text is now sent as soon as it is persisted, while audio synthesis continues. Optional `INTERVIEW_TIMING_LOGS=true` logs transcription, question-generation, and speech-synthesis durations without answer content.

## Still required before enabling real interviews

1. Rehearse the pending canonical blueprint migration on an isolated staging clone, then run database-backed authorization, concurrency, reservation, activation, completion, worker and reconciliation tests. This workspace has no `TEST_DATABASE_URL`; Docker's socket is unavailable here.
2. Verify actual Cloudinary private upload/download/delete round trips with test storage and a migrated database.
3. Run the full browser flow with fake audio providers and a test database, then a separate real microphone/speaker/provider smoke test. Check Urdu/English quality and reconnects.
4. Inspect the teacher/student UI at the viewports and accessibility settings in `IMPLEMENTATION_PLAN.md` §12 Phase 8. Only the public sign-in screen has been visually inspected in this workspace.
5. Implement a real clone action if the published editor must offer one.
6. Complete the remaining release matrix, retention/deletion policy, distributed rate limiting if deploying multiple API instances, and deployment readiness checks. The process-local limits do not provide a cluster-wide quota.

These are real release gates. Code compilation and fake-provider tests do not establish database safety or browser audio reliability.

## Migrations and deployment

The latest read-only `prisma migrate status` reports **14 migration directories and one pending migration** on the configured Supabase database. A read-only query of `_prisma_migrations` confirms the first five below have `finished_at` values and no rollback marker. I did not apply a migration in this turn. In order:

- `20260924000000_role_onboarding`
- `20260924001000_assignment_review`
- `20260924002000_attempt_lifecycle`
- `20260924003000_live_attempt_constraints`
- `20260924004000_asset_operations`
- `20260924005000_canonical_assignment_blueprint` — **pending**

Use a staging clone first. From `server/`, run `npx prisma migrate status`, `npm run db:repair-attempts:dry-run`, then `npm run db:deploy` with the intended `DIRECT_URL`, and verify with `npx prisma migrate status`. The live-attempt unique index may reject duplicate placeholder rows; review repair candidates before using `npm run db:repair-attempts:apply`. The pending canonical migration changes blueprint JSON for eligible legacy assignments, so inspect the rehearsal results before applying it to the configured database. Keep the interview flag off until the release gates above pass.
