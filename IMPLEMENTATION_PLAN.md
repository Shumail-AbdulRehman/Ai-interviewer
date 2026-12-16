# Current implementation and release checklist

Updated 2026-09-26. The previous 10-phase solution/rubric plan is superseded and archived at [docs/archive/IMPLEMENTATION_PLAN_2026-09-26_pre_viva.md](docs/archive/IMPLEMENTATION_PLAN_2026-09-26_pre_viva.md).

The current product definition is [PRODUCT.md](PRODUCT.md). Implementation details and source links are in [PROJECT_FLOW_AND_IMPLEMENTATION_AUDIT.md](PROJECT_FLOW_AND_IMPLEMENTATION_AUDIT.md). This document does not authorize recreating removed student submissions.

## Current end-to-end acceptance path

1. Teacher creates classroom; student requests access; teacher approves.
2. Teacher drafts assignment with title, instructions, private PDF and interview start deadline/durations.
3. Generator creates 4–7 objectives with 2–6 expected-knowledge items; teacher edits/reviews/publishes.
4. Active participants receive one original attempt. Non-members and unauthorized teachers remain denied.
5. Student opens the assignment, performs audio preflight and activates before the deadline without uploading anything.
6. Interview uses conversational Pakistani Urdu/English technical terms and accepts Urdu, English or mixed answers.
7. Semantic navigation handles concise correct, incorrect, partial, unknown, contradictory and corrected answers. Questions include recent conversation and move on after three consecutive probes.
8. Transcript persists under epoch ownership; playback acknowledgement gates listening; reconnect restores the pending/current question safely.
9. Activation before due time permits completion afterward, bounded by session maximum and common 30-second finalization grace.
10. Completion transaction queues evaluation. Worker validates objective scores/evidence and backend computes the percentage.
11. Student sees only their own score/breakdown/feedback. Teacher sees score, cited Q/A and full transcript for their classroom.
12. A second interview is blocked unless the teacher explicitly grants a retake, including a post-deadline individual window.

## Release checks

- Run server/client typechecks/builds, unit tests, guarded isolated database tests, Prisma validation/generation and configured lint/browser checks.
- Rehearse both viva migrations on a backed-up staging clone, including historical records and migration guards.
- Stop API/worker during schema upgrade after draining reservations/active attempts; deploy matching application code.
- Verify Supabase accounts, actual private assignment upload/download and worker readiness in staging.
- Verify real microphone/STT/TTS for Urdu, English and code-switching, deadline/refresh/disconnect scenarios and teacher/student results.
- Review real question/evaluation samples with an educator. Synthetic fixtures validate contracts, not model accuracy.

See [implementation status](IMPLEMENTATION_STATUS.md) and [the final report](docs/VIVA_REFACTOR_REPORT.md) for observed results and remaining limitations.
