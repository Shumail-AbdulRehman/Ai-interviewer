# Implementation status — viva refactor, 2026-09-26

The classroom product is being refactored end-to-end into an oral-assessment platform. Old solution workflow and heavy rubric documents are archived; current behavior is described in [PRODUCT.md](PRODUCT.md) and [the source audit](PROJECT_FLOW_AND_IMPLEMENTATION_AUDIT.md).

## Implemented in current source

- Lightweight assessment plans, title/instructions/PDF generation context, reviewed publication.
- Interview eligibility without submissions; assignment-only activation snapshots.
- Unified activation deadline, independent session duration, explicit retake exceptions.
- Semantic answer analysis, bounded conversational memory, capped consecutive probes.
- Urdu/English/code-switch transcription policy and bilingual spoken prompts/fallbacks.
- Objective scoring 0–4, validated student evidence and deterministic overall percentage.
- Student score endpoint/page, teacher score/evidence review, removed solution UI/routes.
- Staged archival migration preserving historical data and remote files.
- Existing authentication, socket/audio reliability, outbox/worker and classroom systems retained.

## Verification record

| Check | Recorded result |
|---|---|
| AI-scope server typecheck | Passed |
| Server unit tests at AI integration checkpoint | 63 passed at consolidated backend checkpoint |
| Fresh isolated database migration | All 16 migrations applied; no schema drift reported |
| Database target | Local disposable `viva_test`, `127.0.0.1:55438` only |
| Database integration suite | 13 tests passed against local PostgreSQL |
| Backend build | Passed |
| Frontend build/unit tests | Passed / 14 tests passed |
| Frontend lint | Exit 0, existing warnings |
| Browser workflows | 15 passed |
| Accessibility checks | 6 passed |
| Visual comparison tests | 14 passed |
| Standalone Prisma validation/generation | Passed |
| Seeded historical upgrade rehearsal | Passed: 14 legacy + 2 viva migrations; archival, history and live-session guards verified |
| Real microphone/STT/TTS/Cloudinary | Not verified in this refactor |
| Remote database migrations | Not performed |

The final command/results ledger belongs in [VIVA_REFACTOR_REPORT.md](docs/VIVA_REFACTOR_REPORT.md). Results reflect the completed checks; external provider and hardware verification remain separate limitations.

## Deployment requirements and remaining limits

Back up/rehearse the two new migrations, drain `CREATED`/`IN_PROGRESS`/`COMPLETING` attempts, then stop API/worker during the breaking schema upgrade. Archive records retain historical metadata; private remote files are not deleted. Published incompatible historical plans require a new assignment. Converted drafts require review.

Assignment interviews now stream PCM to ElevenLabs Scribe v2 Realtime; provider VAD commits the answer after a pause. Browser loudness still starts speech capture, and TTS still synthesizes a complete question. Acoustic Urdu/English accuracy, generated-question quality and semantic evidence correctness require live and educator-reviewed evaluation. Structural validation cannot prove model judgments correct. Provider analysis failure is conservative unknown, and final grading is separate.

The interview feature flag remains false by default. `ELEVENLABS_API_KEY` is now required for assignment interviews. Read [README.md](README.md) for startup and migration commands.
