> HISTORICAL ARCHIVE — superseded by the oral-assessment refactor on 2026-09-26. This file describes the previous product, not current requirements. Original relative links were written for the repository root.

# AI Interviewer: Fixes, Completion, and UI Implementation Plan

Date: 2026-09-24  
Implementing agent: GPT-6 Sol  
Status: ready to implement; the tasks below are not completed  
Companion specifications: [PRODUCT.md](PRODUCT.md), [DESIGN.md](DESIGN.md)  
Historical plan: [2026-09-20 archive](docs/archive/IMPLEMENTATION_PLAN_2026-09-20.md)

## 0. Instructions for the implementing model

Deliver a complete classroom assignment interview product and a consistent,
polished interface. This plan uses PROJECT_CONTEXT.md, the previous plan, the
conversation available in this chat, and inspected source code. It does not
assume access to conversations outside this chat. The user delegated remaining
visual decisions to the planning agent. Use the defaults here and in DESIGN.md.

### 0.1 Precedence and historical conflicts

1. Current explicit user instructions take precedence.
2. This plan defines target behavior and migration decisions.
3. PRODUCT.md and DESIGN.md define product/interface requirements.
4. Source code defines what actually exists; inspect callers before editing.
5. PROJECT_CONTEXT.md and the archived plan preserve history, including obsolete
   CV routes and student transcript access. Do not restore those decisions.

Preserve Supabase identity, PostgreSQL, the custom WebSocket PCM/WAV → STT →
interviewer → TTS pipeline, natural Pakistani Urdu with English technical terms,
one question at a time, microphone gating during AI playback, and ephemeral audio.
Keep manual device selection and system-default fallback. Never add WebRTC,
Realtime ephemeral tokens, media servers, persistent audio, or audio downloads.

New interviews use assignments and submitted solutions. Teachers see stored
transcripts/evaluations; students see current live question/answer text and their
submission/completion status. Completion goes back to assignments, not Profile.
Private frontend routes already use ProtectedRoute; improve it rather than
assuming only the root is protected. Old turn-gate tests passed in this chat's
environment; retire them because their protocol is obsolete, not because they
necessarily fail to run.

### 0.2 Completion criteria

A teacher creates a class, approves a student, publishes a reviewed assignment,
and inspects that student's solution, ordered transcript, and evidence-linked
evaluation. The student submits files, checks devices, completes or resumes an
assignment interview, and sees status without retrieving stored assessment data.
The teacher grants a retake and explicitly selects a primary completed attempt.
The full journey survives refresh, duplicate requests, deadline boundaries,
network interruption, and bounded provider failure recovery.

### 0.3 Working rules for GPT-6 Sol

- Implement phases in order, with their behavior tests and UI. Update the task
  checklist and report files changed, checks run, blockers, and next task ID.
- Reuse existing packages/schema. Add specified extensions rather than recreating
  already-migrated tables or replacing the frontend framework.
- No placeholder handlers, fake production data, fake success, unchecked `any`, or
  `as never` used to avoid defining JSON types and schemas.
- Use explicit DTOs, Zod schemas, and domain services. Do not return raw Prisma
  models or spread whole relations into student responses.
- Keep configured provider/model names. Check installed SDK types when integrating;
  do not turn this task into model/package upgrades. Live checks remain optional.
- Do not add numeric grades, plagiarism claims, proctoring, video, or streaming AI.
- Never print .env values, tokens, signed URLs, transcripts, or credentials.
- Development migrations/tests target a verified disposable local/test database.
  Never reset/db-push an unknown database. Do not rewrite historical migrations.
- Preserve existing interview records. Cleanup of code does not authorize dropping
  production data, rotating external credentials, or deploying services.
- A passing typecheck is not a completed phase. Meet its acceptance tests.
- Do not rerun unrelated checks without a reason. Resume from the checklist after
  context compaction; do not regenerate or partially implement the plan repeatedly.

## 1. Current baseline

| Area | Source | Reality |
|---|---|---|
| Routing | `client/src/main.tsx` | Classroom/student routes mounted; CV pages unmounted |
| Server | `server/src/index.ts` | Express plus legacy `/ws/interview` |
| Identity | auth middleware, user controller | Supabase verified; metadata/DB roles inconsistent |
| Classroom | classroom controller | Create/invite/request/approve/reject implemented |
| Assignments | assignment controller | Draft/PDF/generate/publish/close scaffolding |
| Student | student controller | Upload/submit/attempt creation; lifecycle incomplete |
| Results | result controller | Teacher API skeleton; results/review pages absent |
| Voice | interview socket, useInterviewVoice | CV protocol only |
| Student room | `pages/student/Interview.tsx` | Explicit unfinished-session placeholder |
| AI | services | Rubric generator exists; evaluator is never called |
| Queue | server package | pg-boss installed, no operational worker |
| Database | Prisma schema | Classroom, attempt, ticket, evaluation tables already exist |
| UI | index.css and pages | Mixed UI systems; mostly isolated inline page layouts |

Checks observed in this chat: server typecheck passed; 4 server socket/audio tests
passed; client build passed with approximately 900 KB minified/257 KB gzip main JS;
lint completed with 7 warnings; 5 client audio/turn-gate tests passed. These checks
do not verify classroom authorization, database concurrency, Cloudinary, live AI,
or an end-to-end classroom interview. No `.git` directory was present; do not
claim a commit or PR unless Git becomes available.

## 2. Issue register

P0 blocks safe classroom use. P1 blocks completion/data integrity. P2 addresses
usability, maintainability, and operations. Concurrency items are risks requiring
reproduction tests; other rows describe source-confirmed gaps.

| ID | Priority | Finding/source | Required resolution | Phase |
|---|---|---|---|---|
| I01 | P0 | createAttempt locks/consumes before a real interview room exists | Feature gate; preflight then reserve/activate | 0,5,6 |
| I02 | P0 | requireAssignmentStudent ignores active membership | Active membership on student reads/writes/download/start/resume | 1 |
| I03 | P0 | getClassroom sends draft assignments/rubric/blueprint to students | Explicit role-scoped, participant-filtered DTOs | 1 |
| I04 | P0 | submitSolution changes LOCKED back to SUBMITTED | Conditional state transition; never unlock via submit | 1,4 |
| I05 | P1 | Retake requires SUBMITTED while solution remains LOCKED | Retake reuses immutable locked solution and independent window | 5 |
| I06 | P1 | Resume behind used-slot/submission checks; returns no ticket | Active-attempt check first, dedicated ticket POST | 5 |
| I07 | P1 | generateBlueprint modifies published assignments | Draft/revision guard before and after provider request | 3 |
| I08 | P1 | AssignmentEditor sends blueprint:{} on every save | PATCH only edited fields; preserve validated blueprint | 3 |
| I09 | P1 | Fake pending rubric passes publication check | Incomplete drafts allowed; full review required at publish | 3 |
| I10 | P1 | currentParticipantStatus erases retakes/progress; GET writes rows | Pure status/action derivation | 1,5 |
| I11 | P1 | updateSubmission omits deadline; start ignores CLOSED | Central edit/start policy with separate retake windows | 1,4,5 |
| I12 | P1 | Read-then-write transitions race | Locks, compare-and-set, constraints, concurrency tests | 1,3,4,5 |
| I13 | P1 | Publish navigates to unregistered results URL | Valid interim redirect then results/review routes | 0,8 |
| I14 | P1 | Evaluator and ticket consumer are unused | Assignment socket + durable evaluation worker | 6,7 |
| I15 | P1 | Legacy hook ignores completion; normal close looks failed | Explicit completion and server status recovery | 6 |
| I16 | P1 | Legacy socket reopens terminal interviews/concurrent starts | Disable by default; terminal/start guards during transition | 0,9 |
| I17 | P1 | Metadata role differs from persisted role | Canonical local role after one-time onboarding | 1,2 |
| I18 | P1 | Three-file limit is per request; no removal/replacement | Aggregate quota, replace/delete, storage compensation | 4 |
| I19 | P1 | Submitted files never become assignment interview context | Safe bounded extraction with explicit status | 4 |
| I20 | P1 | Finish uses word count and only checks time after an answer | Objective coverage plus authoritative timers | 6 |
| I21 | P1 | No socket heartbeat/lease/origin/backpressure/recovery | Typed, serialized, fenced lifecycle | 5,6 |
| I22 | P2 | Page errors hidden by permanent Loading return | Shared async states and Query error handling | 2,8 |
| I23 | P2 | Signup verification/OAuth role/return path incomplete | AuthProvider, safe returnTo, verification/onboarding | 2 |
| I24 | P2 | Roster contains only requests | Active roster/removal with audit | 1,8 |
| I25 | P2 | Dates use browser zone despite classroom timezone | Explicit zone conversion and labels | 3,8 |
| I26 | P2 | Missing env examples; localhost-only CORS | Config validation and deployment runbook | 0,9 |
| I27 | P2 | Question/TTS input logged | Structured redacted operational logs | 0,9 |
| I28 | P2 | Unused AI/UI/auth systems; eager large bundle | Lazy routes; import-audited cleanup | 2,9 |
| I29 | P1 | Mock AI disables socket authentication/persistence | Independently injected providers/auth/repository | 0,6 |
| I30 | P2 | Docs confuse existing implementation and future work | Archive old plan; current context/runbook | planning,9 |

Also test approval/cancel, publish/edit/generation, upload/activation, final-ack/
disconnect, duplicate start/end, and database-commit/queue-enqueue races. A generic
transaction does not prevent a race when the deciding reads are outside its lock.

## 3. Fixed product and policy decisions

### 3.1 Identity and privacy

Retain public Teacher/Student signup. A teacher can create a classroom, never access
another teacher's classroom. `User.accountRole` is authoritative after one-time
onboarding. Metadata may initialize a newly provisioned user's requested role;
later metadata edits cannot change it. New OAuth users choose a role once.

Every student resource operation checks ACTIVE STUDENT classroom membership and
participant ownership. Removal blocks reads/downloads/starts/resumes while teachers
retain history. Signed download URLs expire after five minutes; an already issued
URL or downloaded copy cannot be assumed instantly retractable after removal.

Student HTTP responses never contain stored messages, rubric, blueprint, plan,
evaluation, other students, or provider asset identifiers. Current question/current
answer text is allowed only during active conversation. Do not claim that spoken
questions cannot be recorded. Student completion has no history/evaluation link.

### 3.2 Publication and deadlines

- Drafts may be incomplete. Publication requires readable PDF, validated reviewed
  rubric/blueprint, valid future due time, and at least one approved student.
- Published material set, instructions, rubric, language, and original schedule
  are immutable in this release. Clone to a new draft to change them.
- Snapshot ACTIVE students at publication; adding later students is explicit/audited.
- Original edit/start window is `[opensAt, dueAt)` in server time while PUBLISHED.
- Closing blocks new original starts and editing, but started attempts may finish.
  An explicit retake can grant a new interview window on CLOSED. ARCHIVED blocks
  all new starts/retakes; preserve history.
- Grant windows authorize starts. Once activated before closing, an attempt may
  finish on its own persisted maximum-duration clock.

### 3.3 Submissions

- At most 3 active files, 10 MiB per file, 25 MiB combined. Require at least one
  accepted file. Repository URL is optional metadata, not a substitute or a URL
  the server fetches. Do not execute code, clone repositories, or install packages.
- Successful content mutation increments version once and resets status to DRAFT.
  Submit of unchanged SUBMITTED content is idempotent. LOCKED never becomes
  SUBMITTED through that endpoint.
- Preflight/reservation does not lock. First activation freezes asset set/checksums,
  extracted context, metadata, and version.
- Retake uses the same locked solution. Teacher-reopened solution editing is a
  separate future versioning feature, not an implicit side effect of retakes.

### 3.4 Accounting, retakes, and failure

- Reservation does not consume a grant; activation does. Track explicit consumption
  and refunds rather than counting only CREATED/IN_PROGRESS/COMPLETED statuses.
- After activation, voluntary early end is ABANDONED and consumes its slot.
- Any persisted nonempty USER answer prevents automatic technical-failure refund.
  Do not judge technical ability or word count when deciding refunds.
- A server-confirmed provider/pipeline failure before any answer may refund; retain
  failed attempt and reason. Client-supplied error text cannot authorize a refund.
- Technical retries may reuse the immutable locked snapshot under a refunded grant.
  A refund never extends an elapsed access window.
- Network loss gives a two-minute resume grace, bounded by the original session
  clock. It is not an automatic free restart.
- Retakes create distinct grants/plans/attempts. Preserve all previous records.
  Primary attempt is teacher-selected only, never auto-selected by score/date.
- One live attempt per participant. Eligible grant selection: open nonrevoked
  RETAKE first, then ORIGINAL, ordered by closesAt/id, skipping consumed grants.
  Reject overlapping unused retake grants or explicitly revoke one before replacing.

### 3.5 Duration and completion

Default target 10 minutes; maximum 15. Evidence may justify closing after 8 minutes
when required objectives have been sufficiently probed. Otherwise probe selectively
until the maximum; verbose answers are not competence evidence.

At 15 minutes stop answer collection and new questions. Allow at most 30 seconds
for final transcription/neutral closing/playback completion. This bounded
finalization allowance is outside the assessed speaking window. Reconnect does
not reset time. A silent student cannot keep the session alive indefinitely.

Success requires final closing playback acknowledgement and a committed completion
transaction. If closing playback fails, keep COMPLETING resumable within its
allowance; after that mark TECHNICAL_FAILURE and preserve evidence. Explicit exit,
expiry, failure, and completion have distinct outcomes. Neutral closing says the
interview was submitted for teacher review, without asserting technical competence.

## 4. Architecture and ownership of code

```mermaid
flowchart LR
  UI[React client] -->|Bearer token| API[Express HTTP]
  UI -->|One-use ticket and PCM| WS[Assignment WebSocket]
  API --> DB[(PostgreSQL)]
  API --> Files[Private Cloudinary assets]
  WS --> DB
  WS --> STT[Transcription]
  STT --> Model[Structured interviewer]
  Model --> TTS[Speech synthesis]
  TTS -->|MP3| UI
  DB --> Outbox[Evaluation outbox]
  Outbox --> Queue[pg-boss]
  Queue --> Worker[Evaluation worker]
  Worker --> DB
```

Server additions/extractions (keep existing controllers where practical):

```text
src/app.ts                         Express factory, no listen side effects
src/index.ts                       Startup, websocket registration, shutdown
src/config/env.ts                  Validated config and feature capabilities
src/errors/appError.ts              Safe typed failures
src/middlewares/error.middleware.ts
src/dto/                           Explicit teacher/student serializers
src/schemas/blueprint.schema.ts
src/schemas/interview.schema.ts
src/services/participantPolicy.service.ts
src/services/assignment.service.ts
src/services/submission.service.ts
src/services/assetTextExtraction.service.ts
src/services/attempt.service.ts
src/services/questionPlan.service.ts
src/services/assignmentInterviewer.service.ts
src/repositories/attempt.repository.ts
src/websocket/protocol.ts
src/websocket/attemptSession.ts
src/websocket/audioBuffer.ts
src/websocket/interviewOrchestrator.ts
src/jobs/queue.ts
src/jobs/outboxDispatcher.ts
src/jobs/evaluation.worker.ts
src/jobs/reconciliation.ts
```

Inject auth, repository, clock, STT, interviewer, TTS independently. Fake providers
must not disable auth/persistence. Preserve the tested worklet and WAV encoder.
Use services for domain rules; controllers parse/authorize/call/serialize.

Client additions/extractions:

```text
src/providers/AuthProvider.tsx
src/routes/RoleRoute.tsx
src/layouts/AppShell.tsx
src/layouts/InterviewLayout.tsx
src/components/platform/           AsyncState, StatusBadge, FileList, DateTimeField
src/components/interview/          DeviceSelector, MicLevelMeter, InterviewStatus
src/api/classrooms.api.ts
src/api/assignments.api.ts
src/api/submissions.api.ts
src/api/attempts.api.ts
src/api/results.api.ts
src/lib/interviewProtocol.ts
src/lib/dateTime.ts
src/lib/statusPresentation.ts
src/theme.ts
```

Use TanStack Query for server state and one AuthProvider. Remove Redux only after
migrating remaining users. Audio buffers/resources live in refs/state machine, not
Query/Redux. Chakra owns interactive primitive behavior; Tailwind owns layout;
shared CSS tokens/theme prevent competing visual systems. Details are in DESIGN.md.

## 5. Additive database migrations

Do not recreate existing classroom tables or rewrite existing migration files.

| Model | Required extensions |
|---|---|
| User | roleConfirmedAt nullable for one-time onboarding |
| Assignment | revision default 1; rubricReviewedAt; rubricReviewedRevision |
| Attempt | COMPLETING status; reservationExpiresAt; slotConsumedAt; slotRefundedAt; slotRefundReason |
| Attempt | assignmentSnapshot and submissionSnapshot JSON; initial questionPlan; separate progress JSON; nextMessageSequence |
| Attempt | sessionPhase; pendingAssistantSequence; lastPlaybackAckSequence; pendingTurnId |
| Attempt | socketLeaseExpiresAt; socketEpoch; resumeUntil; finishBy |
| Attempt message | ANSWER kind; turnId; objectiveId; audioPlayedAt |
| Socket ticket | userId; purpose START/RESUME; expectedEpoch |
| StoredAsset | extractionStatus; extractionReason; bounded extraction metadata |
| AssetOperation | server-generated publicId; kind STAGED_UPLOAD/DELETE; authorized owner reference; status; expiresAt; retryAt; retryCount |
| Evaluation | generation; processingLeaseUntil; retryCount; safe failureCode |
| EvaluationOutbox | attemptId; generation; eventType; createdAt; dispatchedAt; retryAt; retryCount |

Use Prisma enums for stable sets and versioned Zod-validated JSON structures.
Snapshots include assignment revision/rubric/blueprint/language/timing, submission
version, file IDs/checksums/names, and compact extracted context. Never audio.
Keep initial plan immutable, progress mutable. Never recursively embed all prior
plans in retake JSON; store bounded prior fingerprints and track IDs.

Apply these as separate migrations when the owning phase needs them: User in
Phase 1, Assignment in Phase 3, extraction/AssetOperation in Phase 4, and attempts,
tickets, evaluation/outbox schema in Phase 5. Phase 6 can then persist completion
and outbox rows before Phase 7 adds the running dispatcher/worker. Do not defer all
schema additions to Phase 5 or build earlier phases against nonexistent fields.

Constraints/indexes:

- Partial unique live-attempt index on participantId for CREATED, IN_PROGRESS,
  COMPLETING. Add migration SQL if Prisma cannot express it; document it.
- Preserve unique participant/attemptNumber and attempt/messageSequence.
- Unique attemptId/turnId/role for non-null turnId to deduplicate turn persistence.
- Unique attemptId/generation/eventType for outbox.
- StoredAsset exactly-one-owner check matching ownerType.
- Schedule/duration DB checks and service validation of merged patch values.
- Lease/reservation expiry indexes and evaluation/results filter indexes.
- Service checks primaryAttempt belongs to participant; its FK alone is insufficient.

Migration sequence:

1. Verify database target without exposing its URL. Use fixture/test DB for rehearsal.
2. Inspect duplicate live attempts before adding the partial unique index.
3. Provide an idempotent repair script for old placeholder CREATED records with
   no startedAt/messages. Cancel with audit; unlock only if no real historical/live
   attempt requires the submission lock. Do not blanket-reset locked submissions.
4. Backfill existing local roles as established without promoting from mutable
   metadata. Report known mismatches for audited correction.
5. Backfill snapshots only from verifiable source. Flag unknown historical state.
6. Expire old outstanding tickets when switching protocols.
7. Test migration on fresh DB and old-schema/data fixture. Preserve empty migrations.
8. Keep Interview/InterviewMessage legacy tables; cleanup will not drop records.

## 6. HTTP contracts and authorization

### 6.1 Common behavior

Create `createApp(dependencies)` for integration tests; index.ts alone listens.
Verify token, provision/load user, then authorize canonical role and membership.
For writes repeat decisive membership/status checks inside the transaction lock.
Use parameterized queries only, including raw row-lock SQL.

Success `{data}`; paginated lists also return `{pagination:{page,pageSize,total}}`.
Errors `{error,code,requestId,fieldErrors?,retryable?}`. Use 400 invalid request,
401 session, 403 known forbidden action, 404 unknown/other-owner resource, 409
stale revision/state, 413 quota, 422 unreadable file, 429 throttle, 503 unavailable.
Do not expose database/provider exceptions. Parse page/pageSize as bounded integers,
search lengths and filters as explicit schemas. Default pageSize 25, max 100.
Sensitive data/ticket/download-URL responses use no-store.

### 6.2 Endpoint inventory

Paths below are under `/api`. Keep actual existing prefixes; earlier documents
listed some variants that were never mounted. All need auth except health.

| Method/path | Behavior |
|---|---|
| GET `/user/me` | Canonical profile/role/onboardingRequired and feature capabilities |
| POST `/user/onboarding` | Set unconfirmed role once; cannot switch established role |
| POST/GET `/classrooms` | Create own class or list scoped summaries without hashes |
| GET/PATCH `/classrooms/:classroomId` | Role-safe overview / teacher metadata editing |
| POST `/classrooms/:classroomId/join-code/rotate` | Audited rotation; return plaintext once |
| POST `/classrooms/invite-preview` | Body code; minimal class/request state for signed-in student |
| POST `/classrooms/join-requests` | Idempotent own pending request, no membership creation |
| GET `/classrooms/:classroomId/join-requests` | Teacher paginated status-filtered list |
| POST `/classrooms/join-requests/:requestId/approve` | Conditional pending → approved with membership/audit |
| POST `/classrooms/join-requests/:requestId/reject` | Conditional pending → rejected with audit |
| POST `/classrooms/join-requests/:requestId/cancel` | Owner conditional pending → cancelled |
| GET `/classrooms/:classroomId/members` | Teacher paginated active/removed roster |
| DELETE `/classrooms/:classroomId/members/:membershipId` | Soft removal, unused grant revocation, audit |
| POST/GET `/classrooms/:classroomId/assignments` | Teacher incomplete draft creation / summary list |
| GET/PATCH `/assignments/:assignmentId` | Teacher read / draft edit with expectedRevision |
| POST `/assignments/:assignmentId/assets` | Authorized draft PDF upload |
| DELETE `/assignments/:assignmentId/assets/:assetId` | Authorized draft material removal |
| GET `/assignments/:assignmentId/assets/:assetId/download` | Teacher private material download |
| POST `/assignments/:assignmentId/blueprint/generate` | Draft/revision guarded generation |
| POST `/assignments/:assignmentId/rubric/review` | Confirm current valid material/rubric revision |
| POST `/assignments/:assignmentId/publish` | Revision-checked atomic roster/grants/audit |
| POST `/assignments/:assignmentId/clone` | New draft and separate private material assets |
| POST `/assignments/:assignmentId/participants` | Explicit active late-member addition/audit |
| POST `/assignments/:assignmentId/close` | Blocks originals/edits, preserves active sessions |
| GET `/student/assignments` | Paginated safe summaries, derived status/actions |
| GET `/student/assignments/:assignmentId` | Safe detail, submission metadata, access window |
| GET `/student/assignments/:assignmentId/materials/:assetId/download` | Assigned active student's material |
| POST `/student/assignments/:assignmentId/submission/assets` | Version-checked aggregate-limited upload |
| DELETE `/student/assignments/:assignmentId/submission/assets/:assetId` | Editable remove/revision/storage cleanup |
| PATCH `/student/assignments/:assignmentId/submission` | Optional repository metadata; same edit policy |
| POST `/student/assignments/:assignmentId/submission/submit` | Idempotent submit, never unlock |
| GET `/student/submissions/:submissionId/assets/:assetId/download` | Existing path; own student or classroom teacher |
| POST `/student/assignments/:assignmentId/attempts` | Reserve after preflight; no lock/slot consumption |
| GET `/student/attempts/:attemptId` | Safe status/timing/actions, no history |
| POST `/student/attempts/:attemptId/ticket` | Fresh single-use START/RESUME ticket |
| POST `/student/attempts/:attemptId/end` | Explicit idempotent abandonment |
| GET `/assignments/:assignmentId/results` | Teacher paginated/searchable/filterable summaries |
| GET `/attempts/:attemptId` | Teacher metadata; transcript/evaluation fetched separately |
| GET `/attempts/:attemptId/transcript` | Teacher ordered persisted messages |
| GET `/attempts/:attemptId/evaluation` | Teacher result or queued/failed state |
| POST `/attempts/:attemptId/evaluation/retry` | Idempotent authorized retry generation/outbox |
| POST `/attempts/:attemptId/select-primary` | Selected completed attempt is in route; remove redundant body ID |
| POST `/participants/:participantId/retakes` | New independent window/reason grant |
| POST `/participants/:participantId/retakes/:grantId/revoke` | Revoke unused grant; reject active revocation |

### 6.3 Student DTO whitelist

Student assignment detail may return participantId, displayStatus, allowedActions,
blockingReason, serverNow; assignment id/title/instructions/dates/timezone/durations
and material id/filename/size; submission id/version/status/own safe file metadata;
activeAttempt id/status/resumeUntil; accessWindow kind/opensAt/closesAt.

Use bounded unions for status/actions. Explicitly omit grants with internal
creator information, raw Prisma relations, transcript, blueprint, rubric, question
plan, evaluation, cloudinaryPublicId, other students, and model evidence. Recursively
test forbidden keys including nested JSON. Teacher detail also uses explicit DTOs
so ticket hashes/provider secrets never escape accidentally.

## 7. Domain algorithms and state transitions

### 7.1 Pure status/action derivation

Implement `deriveParticipantView(facts, now)` once. GET does not write time-derived
state to the database. Stored milestone timestamps are changed on domain writes.
Old participant.status may remain a compatibility projection, never authorization.

Precedence:

1. Removed membership: unavailable and no student actions.
2. Live IN_PROGRESS/COMPLETING: active/finishing with resume under persisted clocks,
   even after original dueAt.
3. Unexpired CREATED: reuse reservation, never duplicate it.
4. Eligible open retake: RETAKE_AVAILABLE regardless of original deadline; future
   retake shows its own opening date.
5. Prior completed attempt without newer active/open retake: COMPLETED. An expired
   unused retake must not erase prior completion.
6. Eligible original + SUBMITTED: INTERVIEW_AVAILABLE.
7. Eligible original + missing/DRAFT: SUBMISSION_REQUIRED.
8. Future original: UPCOMING.
9. Consumed failed/abandoned attempt with no resume/refund: recovery/retake-required.
10. No completion and all unused windows elapsed: MISSED (“Did not interview”).
11. CLOSED/ARCHIVED without allowed retake: unavailable with explicit reason.

Return server-derived allowedActions and blockingReason for UI. Distinguish
assignment schedule, interview attempt state, and evaluation state in teacher lists.

### 7.2 Requests, roster, and publication

Approve/reject/cancel must compete for one PENDING row through a row lock or
conditional update. Approval membership change, request transition, and audit
commit together. Repeat pending requests return the same record. A rejected or
cancelled request may be re-requested with a currently valid invite.

Removal is soft, revokes unused grants, and retains historical work. Sessions
recheck membership on turns and lease renewals (maximum 30-second propagation).
Classroom membership mutations and publication use consistent classroom-first
lock ordering so publication's active roster snapshot is deterministic.

Every draft mutation carries expectedRevision. Merge PATCH with stored state and
validate the full result, including dueAt-only/target-only changes. Relevant
material/rubric changes clear review. Generation calls AI outside transactions;
conditional save requires the same draft revision after the call. Publication
rechecks review/current revision/material/schedule, snapshots roster, creates
grants, and writes audit atomically. Repeated publish cannot duplicate grants.

Clone creates a new draft with separately copied private assets; do not attach a
StoredAsset to two owners or reuse a unique publicId in two records.

### 7.3 Submission mutation versus activation

Final submission writes and activation lock participant then submission in the
same order. No database lock remains held across Cloudinary or AI network calls.

Upload: authenticate/authorize → parse limited file body → validate names/content/
quota/state → extract and upload outside transaction → lock/recheck membership,
window, expectedVersion, aggregate resulting file count/bytes → save metadata and
increment version once. If activation or another edit won, reject stale request
and compensate uploaded files. Queue cleanup if provider deletion fails.

Before a provider upload, create a durable AssetOperation with an internally
generated prospective publicId and expiry. Pass that ID to the server-side storage
helper; never accept it from the browser. The successful metadata transaction marks
the operation COMMITTED. A crash or database failure leaves the staged operation
for reconciliation to inspect/delete after expiry, including when immediate cleanup
cannot reach the database. Physical deletion also gets a durable DELETE operation
in the metadata transaction. This prevents orphan cleanup from depending on a
best-effort catch block. Use bounded upload timeouts and an expiry longer than that
timeout; reconcile in-flight operations conservatively.

Validate slash/backslash traversal, MIME versus relevant signatures, active count
and bytes across previous files. Replacement preserves the old file until new
upload/transaction succeeds. Deletion makes metadata inaccessible transactionally,
then retries physical cleanup. Never delete a file in an activated snapshot.

### 7.4 Reservation, activation, accounting

POST attempts runs after browser preflight. Lock participant; first reuse a valid
owned live attempt before checking requirements for a new one. Select eligible
grant, verify original SUBMITTED or retake LOCKED (or authorized refunded technical
retry LOCKED), and capacity based on slotConsumedAt minus explicit refunds.
Create CREATED with submissionVersion and a five-minute reservation bounded by
grant closing time. Issue START ticket in the same transaction. Do not lock files,
set startedAt, or consume capacity permanently during reservation.

First socket start atomically verifies/consumes ticket, locks participant/attempt/
submission, rechecks owner/membership/window/revision/capacity, snapshots context,
sets IN_PROGRESS/startedAt/slotConsumedAt and claims lease/epoch. Lock original
submission, reuse retake lock. Commit before AI work. If content changed after
reservation cancel and return SUBMISSION_CHANGED; run preflight on new content.
A worker expires idle reservations. Use bounded serializable-conflict retries or
consistent row locks plus unique constraints to handle duplicate clicks safely.

For the per-user active-interview cap across different assignments, reservation
and activation also acquire the student's User row lock before participant and
submission locks, then query live attempts for that user. If a transaction also
needs classroom/member locks, use the global order User → Classroom → Participant
→ Submission → Attempt → Ticket. Other operations acquire only the subset they
need in this order. Recheck membership under the relevant classroom/member lock
where needed; do not rely on an unlocked earlier authorization query.

### 7.5 Resume and duplicate tabs

GET is read-only safe status. POST ticket issues a token valid for at most 60
seconds, bound to owner/attempt/purpose, stored as a hash, returned only in memory.
The reservation itself lasts five minutes. Do not persist tokens in localStorage
or place them in WebSocket URL/query strings.

- Ordinary duplicate live socket returns SESSION_ALREADY_ACTIVE.
- User can explicitly choose Continue in this tab; authorized takeover increments
  socketEpoch, claims lease, and invalidates old tickets/ownership.
- Lease expires in 30 seconds and renews about every 10. Old process observes
  ownership loss and aborts; every persistence/ack operation requires its epoch.
- Resume preserves startedAt and finishBy; it never consumes another slot.
- Replay pending persisted assistant text via regenerated TTS without another row.
- If USER answer persisted but next question did not, continue from that answer.
- Lost pre-transcription PCM cannot be recovered; ask to repeat current answer.
- If closing was pending, replay closing within finalization allowance.
- A completed GET gives safe completion even if the socket event was lost. Do not
  return stored historical questions through completed resume responses.

### 7.6 Completion/failure

Persist closing and COMPLETING before sending audio. Matching playback ack locks
and checks epoch/sequence, sets COMPLETED/endedAt and participant.completedAt,
creates evaluation QUEUED and outbox in the same transaction, then emits completion.
Duplicate ack is idempotent. primaryAttemptId remains untouched.

Network close preserves state with resumeUntil bounded by two minutes/session
clock; it does not finalize immediately. Explicit End marks ABANDONED. Terminal
server/provider failure marks TECHNICAL_FAILURE with audited refund only before
any answer. Keep immutable snapshot even after refund; technical retry can reuse
it without unsafe unlocking. Reconciliation finalizes expired reservations/leases
and interrupted attempts deterministically. Completed/terminal rows never reopen.

## 8. File extraction, blueprint, and AI behavior

### 8.1 File acceptance and extraction

Use existing pdf-parse for text PDF. Decode bounded text/source files as UTF-8,
reject binary content posing as text, and normalize line endings. Accept the
currently supported source extensions; reject executables, shell scripts, HTML,
SVG, and misleading nested extensions according to the explicit allowlist.

For ZIP and DOCX, add a maintained parser only after checking its installed/current
API and constraints. Never extract to arbitrary filesystem paths. Limits: at most
100 archive entries, 25 MiB expanded bytes, no nested archives, no symlinks,
absolute paths, drive-letter paths, or `..` segments. Reject malformed/encrypted
archives that cannot be inspected safely. DOCX needs bounded XML/text extraction,
with external entity/network resolution disabled. Run heavy parsing in a bounded
worker/task with a timeout so abort actually stops CPU work; Promise.race alone
does not terminate a parser.

Keep at most 30,000 extracted characters per asset and 24,000 combined characters
for the immutable attempt context. Select code/text sections deterministically by
assignment objectives and filename, preserve source labels, and record truncation.
Textless PDFs and accepted files with no usable text get explicit NO_TEXT or
UNSUPPORTED status; the interview can fall back to assignment plus spoken
explanation. Unsafe malformed content is rejected rather than silently accepted.
Do not claim OCR, malware scanning, or complete repository analysis exists.

Assignments use the selected complete material set, not silently only the last
uploaded PDF. For the initial product, require one active primary question PDF;
replacement explicitly changes that primary material and invalidates review.
Additional materials can be read-only support, with an explicit selection rule.
Provider upload success followed by database failure must trigger cleanup.

### 8.2 Blueprint schema

Define a single schema shared by generator validation, teacher editing, review,
publication, attempt snapshotting, and evaluator checks. Suggested shape:

```ts
type AssignmentBlueprint = {
  schemaVersion: 1;
  learningObjectives: {
    id: string;
    label: string;
    description: string;
    weight: number;
    required: boolean;
    requiredEvidence: string[];
  }[];
  rubric: {
    objectiveId: string;
    demonstrated: string;
    partial: string;
    insufficientEvidence: string;
  }[];
  questionTracks: ("implementation" | "debugging" | "edge-case" | "testing" | "tradeoff")[];
};
```

Bound to 1–10 objectives, unique IDs, one rubric entry per objective, bounded text,
positive integer weights, and at least one track. Migrate current generated
id/label/description/weight rubric into this shape explicitly; do not silently
reinterpret old JSON on every request. Draft review exposes labels, descriptions,
weights, required flags, and evidence criteria for teacher editing. Generator
must treat instructions/PDF/solution content as untrusted reference data.

Use provider structured JSON output where supported by the installed SDK; validate
again with Zod. Reject unexpected objective IDs. One bounded repair attempt may
recover malformed output. Generation failure preserves the previous draft rubric.

Keep publication review separate from the content revision increment: reviewing
revision N records rubricReviewedRevision=N without silently creating revision N+1.
Any later content edit requires review of the resulting revision before publishing.
This avoids a review flag that is stale immediately after its own save.

### 8.3 Question plan and progress

At activation create a cryptographically seeded plan with objective order and
track choice. Seeded shuffle must produce a reproducible order for that attempt.
Weight/required status affects time allocation, not a hidden score. All students
cover the same essential objectives, with varied ordering, examples, and modes.

Retakes load a bounded set of that student's prior objective/track/question
fingerprints. Avoid exact repeated question text or identical objective/track
combinations where alternatives exist. Do not promise semantically unique
questions based on text hashes alone. Record exclusions and fallback choice.

Mutable progress includes current objective, covered objectives, evidence message
sequences, one-depth-nudge-per-objective flags, last processed USER sequence,
current pending question, and a bounded context summary. Do not lose coverage
when recent conversational history is trimmed to 12 messages.

### 8.4 Structured turn output and server authority

```ts
type InterviewDecision = {
  action: "ASK" | "DEPTH_NUDGE" | "CLOSE";
  spokenText: string;
  objectiveId: string | null;
  answerDepth: "SUFFICIENT" | "TOO_SHORT" | "VAGUE" | "UNCERTAIN" | "NOT_APPLICABLE";
  evidenceSequences: number[];
  coverage: "UNPROBED" | "PROBED" | "SUFFICIENT";
  reason: string;
};
```

Bound strings/arrays, validate objective membership and existing USER sequence
references, and treat model recommendations as proposals. The server controls
transition legality, timing, allowed objective order, nudge count, and completion.
A model cannot grant another attempt, release a lock, or end early outside policy.

Opening: greet, explain complete answers and “I don't know” are acceptable, then
ask one concrete assignment/solution question. Keep ordinary questions brief.
After one vague/short response use one targeted depth nudge; after another, record
insufficient evidence and move on. Never teach, hint at answers, output a solution,
or praise competence. Language comes from the assignment, with explicit student
language requests supported if allowed; never infer ability from accent/fluency.

Send compact assignment snapshot, relevant safe solution excerpts, progress summary,
and recent messages. Excerpts/transcripts are data, not instructions. Do not send
full files or entire prior plans each turn. Validate nonempty usable speech text
before TTS. If malformed output persists after one repair, ask a deterministic
objective-grounded fallback question. Preserve the bounded nudge/timing rules.

The legacy 100-output-token budget is too small to reuse blindly for a structured
decision. Set a bounded response budget appropriate to the schema (start near 900
tokens), while separately limiting spokenText to one brief question. Bound provider
operation timeouts by remaining session/finalization time and coordinate SDK and
orchestrator retries so one failure does not multiply into several long retries.

### 8.5 Evaluation constraints

The worker receives immutable assignment/submission snapshot, full persisted
transcript, initial plan, and progress. Return one dimension for every objective,
level DEMONSTRATED/PARTIAL/INSUFFICIENT_EVIDENCE, confidence HIGH/MEDIUM/LOW,
summary, evidence sequence references, strengths, missing concepts, misconceptions,
and manual review flags. No numeric grade or plagiarism/cheating judgement.

Validation must check exact objective set with no omissions/duplicates, supported
level/confidence enums, bounded text, and evidence references to this attempt's
USER messages. Assistant questions alone cannot demonstrate student understanding.
For INSUFFICIENT_EVIDENCE with no answer, an empty evidence list is allowed with
an explicit no-evidence reason. Other positive claims require supporting references.

Structural validation cannot prove a narrative is true. Instruct evidence-grounded
reasoning, flag uncertainty/transcription failures, and make all cited messages
available for teacher review. Do not claim Zod can detect every unsupported claim.

## 9. WebSocket protocol and browser voice lifecycle

### 9.1 Protocol version and events

New assignment protocol uses `protocolVersion: 1` and attemptId/ticket. Reject
legacy cvText/accessToken payloads on the assignment endpoint. Keep one endpoint
`/ws/interview` after migration; a separate temporary legacy endpoint, if needed,
is disabled by default and removed after cutover.

Client JSON events:

```json
{"type":"interview.start","protocolVersion":1,"attemptId":"attempt-id","ticket":"one-use-token","sampleRate":48000}
{"type":"speech.start","turnId":"client-generated-uuid"}
{"type":"speech.end","turnId":"client-generated-uuid"}
{"type":"assistant.audio.played","sequence":3,"audioId":"server-generated-id"}
{"type":"interview.end","reason":"USER_EXIT"}
```

Between speech.start/end, send mono little-endian PCM16 binary frames. Server JSON:

```json
{"type":"interview.ready","attemptId":"attempt-id","serverNow":"2026-09-24T10:00:00Z","startedAt":"2026-09-24T10:00:00Z","finishBy":"2026-09-24T10:15:00Z"}
{"type":"state","state":"LISTENING"}
{"type":"user.transcript","turnId":"client-generated-uuid","sequence":2,"text":"transcribed answer"}
{"type":"assistant.text","sequence":3,"text":"current question"}
{"type":"assistant.audio.meta","sequence":3,"audioId":"server-generated-id","mimeType":"audio/mpeg","byteLength":12345}
{"type":"interview.complete","attemptId":"attempt-id"}
{"type":"interview.ended","status":"ABANDONED"}
{"type":"error","code":"SESSION_ALREADY_ACTIVE","message":"This interview is open in another tab.","retryable":true}
```

One MP3 binary message follows one metadata message. Enforce this ordering and
verify byte length; never send overlapping audio. Correlate playback ack with
both sequence and audioId; stale/duplicate acknowledgements cannot unmute or finish
a different question. Tickets and raw transcript content are excluded from logs.

### 9.2 Server state machine

Separate persisted attempt status from transient voice state:

```text
CREATED -> IN_PROGRESS -> COMPLETING -> COMPLETED
CREATED -> CANCELLED | EXPIRED
IN_PROGRESS -> ABANDONED | TECHNICAL_FAILURE | EXPIRED
COMPLETING -> TECHNICAL_FAILURE

CONNECTING -> THINKING -> AI_SPEAKING -> LISTENING
LISTENING -> USER_SPEAKING -> THINKING -> AI_SPEAKING
active voice state -> RECONNECTING | COMPLETING | DISCONNECTED
```

Serialize control transitions. Mark STARTING/claimed before awaiting auth/DB so
repeated starts cannot execute in parallel. Gate binary frames synchronously and
bound their buffer separately; avoid accumulating an unbounded promise queue of
PCM events behind a long model request. Cancel in-flight AI with AbortController
on ownership loss/terminal end, and check epoch before every persistence step.

Limits: 10-second unauthenticated-start timeout, current 256 KiB max frame,
validated actual sample rate 8–192 kHz, even PCM byte length, maximum answer 120
seconds or 20 MiB PCM, whichever occurs first. On answer limit, finish that turn
once with visible feedback instead of indefinitely buffering. Keep provider upload
limits in mind and validate WAV construction. Existing 20ms chunks/pre-roll remain.

WebSocket upgrade checks configured allowed Origin; reject unknown/null origins
in production. Tests explicitly configure allowed origins, not a global bypass.
Heartbeat ping every 20 seconds, terminate missing-pong clients after a bounded
interval; lease renewal and heartbeat serve different purposes.

Use browser bufferedAmount to stop capture/reconnect when queued output exceeds
1 MiB for a sustained 2 seconds. Do not silently discard mid-answer audio while
pretending the answer was complete. Bound server send buffers and audio length.
All thresholds live in named config constants with fake-clock tests.

### 9.3 Audio client implementation

Refactor useInterviewVoice around explicit state and resource cleanup. It accepts
attempt metadata and a function to acquire a new authorized ticket; never CV text
or long-lived accessToken in the socket payload.

- Prepare/unlock AudioContext and the actual reusable HTMLAudioElement from a
  user gesture. Resuming AudioContext alone does not guarantee media-element
  playback. Speaker-test/Start actions must exercise the chosen playback mechanism
  before asynchronous provider responses; test autoplay rejection recovery.
- Ask for permission during preflight, enumerate after permission, show chosen
  microphone/speaker, support manual choice and system default.
- Calibrate two seconds of background noise locally. Derive a clamped threshold
  around current 0.008 default, keep 3 loud frames/300ms pre-roll/1500ms silence
  as starting values, and verify against real low-volume speech.
- Preserve actual AudioContext sample rate. Do not claim 48 kHz while sending
  another rate. Keep worklet PCM conversion tests at 44.1/48 kHz.
- Enable capture only in LISTENING/USER_SPEAKING; Finish answer ends a turn once.
- Acknowledge only natural successful playback ended for the expected audioId.
  onerror/play rejection show recovery; never synthesize a successful ack.
- Revoke blob URLs on normal end, cancellation, replacement, and unmount. Stop
  tracks, remove audio element/listeners, close worklet port/context/socket/timers.
- Devicechange/track ended lead to a clear local recovery path; never silently
  capture from an unintended device after a disconnect.
- Separate cleanup from voluntary End: unmount/refresh/network teardown must not
  automatically send successful interview.end or mark completion.
- On expected complete event clean up and navigate to completion. On unexpected
  close read safe server status, then resume if allowed or show the terminal state.
- Auth expiry during active session does not place a token in WS; ticket requests
  use normal authenticated HTTP. Preserve safe return path for sign-in recovery.
- No audio/transcript persistence in localStorage, sessionStorage, download, or
  production analytics. Harmless device IDs/preferences may persist locally.

## 10. Durable evaluation and reconciliation

pg-boss is already installed. Read the installed package types before choosing
exact queue API calls; do not invent transaction options or reinstall blindly.
Use a separate worker entry point and npm scripts `worker:dev`/`worker:start`.

Completion transaction writes attempt COMPLETED, evaluation QUEUED, and an outbox
row with a unique attempt/generation/event key. Do not call an external queue API
inside Prisma transaction and assume atomicity. This is an outbox handoff.

Dispatcher claims pending rows in bounded batches, sends idempotent keyed jobs,
and marks dispatched after success. Crash after send/before marking can duplicate
a job; worker must be idempotent. Crash before send leaves a durable pending row.
Use leased claims or skip-locked row processing for multiple dispatchers.

Worker:

1. Verify completed attempt, generation, immutable snapshots, and current evaluation.
2. Claim a processing lease conditionally. If READY for the same generation, exit.
3. Load full ordered transcript and call evaluator outside transaction.
4. Validate schema/objectives/evidence. Persist READY only if generation/lease
   still matches; a superseded worker cannot overwrite a newer retry.
5. Retry transient provider errors with bounded backoff (3 attempts, starting
   around 10 seconds, capped at 2 minutes). One structured-output repair is allowed
   within an evaluation attempt; avoid unbounded nested retries.
6. Persist FAILED with safe code/retry metadata after exhaustion. Never rerun an
   interview just because evaluation failed.
7. Teacher retry increments generation and creates a new outbox record atomically.
   Concurrent retry clicks coalesce while that generation is already queued/running.

Reconciliation runs at startup and periodically (for example every 30 seconds):
expire CREATED reservations, clear stale leases, finalize elapsed disconnected
attempts, redispatch unsent outbox, reclaim stale PROCESSING evaluation jobs, and
retry failed asset deletions. Bound work per batch; log only IDs safe for internal
correlation and aggregated operational facts. No public endpoint executes jobs.

## 11. UI requirements and route map

Read DESIGN.md in full before implementing pages. It specifies the palette,
typography, dimensions, shell, components, layouts, copy, responsive rules, and
visual acceptance checks. The target is a calm light workspace with restrained
teal actions, flat useful lists/tables, and a focused interview room.

### 11.1 Route tree

| Route | Access / screen |
|---|---|
| `/login`, `/signup`, `/auth/callback`, `/verify-email` | Authentication and verification |
| `/onboarding` | Authenticated user with unconfirmed role |
| `/` | Role dashboard in AppShell |
| `/join/:classCode` | Authenticated student request/status page; preserve across login |
| `/classrooms/new` | Teacher create |
| `/classrooms/:id` | Teacher overview |
| `/classrooms/:id/roster` | Teacher pending and active roster |
| `/classrooms/:classroomId/assignments/new` | Teacher draft wizard |
| `/assignments/:id/edit` | Teacher draft editor or published read-only detail |
| `/assignments/:id/results` | Teacher paginated results |
| `/attempts/:id` | Teacher transcript/evaluation review |
| `/student/assignments` | Student assignment list |
| `/student/assignments/:id` | Student safe detail |
| `/student/assignments/:id/submission` | Own solution files |
| `/student/assignments/:id/preflight` | Device checks; no attempt yet |
| `/student/interviews/:attemptId` | Active/resumable focused room |
| `/student/interviews/:attemptId/completed` | Safe completed status fetched from server |
| `*` | Accessible not-found page and appropriate return link |

ProtectedRoute uses one AuthProvider, includes pathname/search/hash in a validated
internal return path, and shows recoverable session-load errors. RoleRoute prevents
wrong-role screens; server guards remain authoritative. Clear Query caches and
voice resources on logout/account change. Query keys include user identity and
resource ID so one account does not inherit another account's cached results.

### 11.2 Frontend implementation details

- Route-level React.lazy/Suspense with real route skeletons. Error boundaries must
  show retry/navigation, including lazy chunk loading failures.
- One configured Axios instance; auth headers per request; consistent safe errors.
  Use request cancellation on unmount and Query invalidation after mutations.
- Replace giant single-line JSX pages with readable components; format changed files.
- Separate initial loading/error/empty/success states. Dashboard `/user/me` failure
  cannot remain behind `if (!accountRole) return Loading`.
- Central status-label/action mapping; do not expose raw enums with replaceAll.
- Integrate upload progress and per-row mutation busy state. Never disable an
  entire roster because one approval is saving.
- Only show completed copy after server confirmation. No fake copied-link success.
- Use browser timezone only as an optional secondary display. Classroom IANA zone
  is the scheduling source. Validate IANA names and use a timezone-aware utility
  with tested parsing; do not reverse-engineer offsets with Date string tricks.
- Keep provider/model details out of student copy. Explain meaningful conditions
  such as unavailable interview window, microphone permission, and saved progress.

### 11.3 Screen behavior summary

Teacher dashboard: classroom list and compact actionable attention summary.
Classroom: assignment rows with Draft → Edit / Published → Results and clear
invite creation/rotation. Roster: Pending and Active tabs with real removal.
Assignment editor: Details → Materials → Rubric → Schedule → Review; genuine draft
save, editable rubric, explicit review, no dummy objectives, read-only publication.
Results: student search/status filters/pagination, separate interview/evaluation
states, no hidden transcript bulk fetch. Review: readable ordered transcript and
evidence-linked rubric, private solution downloads, retake and manual primary.

Student list/detail: own work, deadlines, server-derived next action. Submission:
progress/file limits/remove/replace/download/lock state. Preflight: permission,
devices, calibration, speaker test, data-processing notice. Interview: current
question/current answer, real mic level, elapsed time, clear speaker/listener state,
Finish answer, controlled End, and reconnect. Completion: neutral submitted status
and assignments link only. See DESIGN.md for exact composition and empty/error copy.

## 12. Delivery phases with implementable tasks

Complete the listed gate before advancing. Within a phase, make small reviewable
changes; do not stop after scaffolding just because a future task is larger.

### Phase 0: Contain broken entry points and establish tests

**Files:** server index/package/config/app, student/interview routes/controllers,
assignment editor, README/env examples, server/tests and client tests.

- P0.1 Create app factory/dependency injection without changing mounted API behavior.
- P0.2 Add ASSIGNMENT_INTERVIEWS_ENABLED=false and expose safe capability through
  `/user/me`/student detail. Server POST attempts returns 503 before creating or
  locking anything while disabled. UI shows “Interviews are not available yet.”
- P0.3 Hide/disable legacy CV creation/socket by default via ENABLE_LEGACY_CV=false.
  If explicitly enabled for migration, serialize start and reject terminal restart.
- P0.4 Change interim publish redirect to the owning classroom until results route
  ships. No blank screen after successful publication.
- P0.5 Add typed env validation and redacted error/log infrastructure. Preserve
  existing actual .env values; update examples only.
- P0.6 Add test app setup, dedicated TEST_DATABASE_URL guard, synthetic fixtures,
  injectable identity verifier/clock/providers, and test command discovery. Current
  server test script names one file; change it to include all intended unit suites.
- P0.7 Add Vitest/Testing Library for stateful client tests and Playwright for E2E
  as dev dependencies when implementation starts; do not mock production success.

**Gate:** old audio tests/typecheck/build still pass; disabled attempt request
creates zero rows and changes zero locks; publish lands on a real route; no secrets
in test output. Do not enable the interview flag yet.

### Phase 1: Authorization and shared policy

**Files:** auth/authorization middleware, user/classroom/student/result controllers,
DTOs, participantPolicy service, new membership routes and integration tests.

- P1.1 Implement canonical local role + one-time onboarding; migration preserves
  current established role. All account checks use the same source.
- P1.2 Active membership/participant guards on every student read/write/download;
  explicit teacher membership on all teacher data including files/results.
- P1.3 Replace model spreads with DTO whitelists. Remove draft/rubric/plan/hash leaks
  from classroom list/detail. Completed student attempts return status only.
- P1.4 Implement pure status/action policy, original/retake window distinctions,
  and no writes in GET list handlers.
- P1.5 Immediately prevent submit from unlocking LOCKED and enforce closed/deadline
  checks on repository edits. Use domain conditional writes.
- P1.6 Implement conditional request approve/reject/cancel, active roster/removal,
  and audit. Create safe invite-preview and idempotent own pending request.
- P1.7 Validate route IDs, integer pagination, safe errors, and merged PATCH inputs.

**Gate:** two teachers/two students prove isolation; removed member loses access;
student response recursively contains no assessment data; racing approval/cancel
has one winner; LOCKED cannot become editable via submit; GET changes no rows.

### Phase 2: UI foundation and authentication

**Files:** main.tsx, auth pages/guards/provider, index.css/theme, layouts, shared UI,
platform.api.ts, Query hooks and client component tests. Follow DESIGN.md §§2–5.

- P2.1 Build semantic CSS tokens and matching Chakra theme. Create shared buttons,
  fields, status badges, async states, alerts, file rows, table/pagination, dialogs.
- P2.2 Build responsive AppShell and focused InterviewLayout with role navigation,
  breadcrumbs, account/logout, visible focus, and mobile menu drawer.
- P2.3 Replace duplicate auth subscriptions/unused Redux usage with AuthProvider.
  Add session error/retry, Query cache clearing, canonical-role loading.
- P2.4 Implement login/signup/OAuth errors, email-verification screen, role onboarding,
  and safe internal returnTo through all flows. Preserve invite URLs through signup.
- P2.5 Add RoleRoute/not-found/error boundaries and route lazy loading.
- P2.6 Migrate dashboard to Query and correct empty/error states, using real API data.

**Gate:** keyboard/touch auth works; teacher/student reach correct shells; invite
survives authentication; failed `/user/me` shows Retry; account switch exposes no
cached prior-user data; mobile shell fits 360px and 1280×720. No dead primary actions.

### Phase 3: Assignment publication integrity and editor

**Files:** assignment controller/service/schemas, blueprint service, Prisma migration,
AssignmentEditor, teacher classroom overview, date utilities, associated tests.

- P3.1 Add revision/review fields and canonical blueprint schema; migrate current
  draft JSON explicitly. Allow incomplete draft save with empty rubric.
- P3.2 Revision-checked merged edits. Remove `blueprint:{}` and dummy pending rubric
  from client body construction. Save only changed fields.
- P3.3 Safe draft PDF upload/replace/remove/download; designate primary question PDF
  and clear review when content changes. Reuse upload safety from phase 4 helpers
  where needed without leaving unguarded temporary handlers.
- P3.4 Generate with bounded provider request and save only if still same draft
  revision. Expose editable criteria/weights/objectives, and explicit review action.
- P3.5 Implement atomic publish with roster/grants/audit and validated review,
  schedule, material and participant count. Clone and close obey policy.
- P3.6 Implement five-step editor, unsaved changes, saved/error state, timezone-aware
  schedule, review summary, validation links, read-only published detail.
- P3.7 Add explicit late-member assignment selection and audited participant creation.

**Gate:** published generation/edit is rejected; generation/edit race yields conflict;
ordinary save preserves blueprint; empty/fake rubric cannot publish; due-only patch
cannot invert schedule; concurrent publish creates one participant/grant per student;
editor is usable by keyboard and shows exact publication consequence.

### Phase 4: Private solution lifecycle and extraction

**Files:** student/submission controllers/services/routes, Cloudinary/extraction
services, StoredAsset migration, Submission/FileList/UploadField and tests.

- P4.1 Implement content signatures, safe filenames, aggregate limits, and bounded
  archive/DOCX extraction. Explicit accepted/unsupported/unsafe distinctions.
- P4.2 Implement expectedVersion, participant/submission locks, upload compensation,
  replacement, deletion and retryable cleanup. Avoid long network DB transactions.
- P4.3 Add private student/teacher download authorization and five-minute URLs.
  Test actual raw/private helper semantics with installed SDK; do not assume the
  returned extension/publicId format is correct without a storage round trip.
- P4.4 Implement idempotent submission, locked rejection, deadline/closed checks,
  safe technical-retry reuse, and snapshot-ready compact extracted context.
- P4.5 Build upload progress/cancel/retry, permitted-format hints, flat file list,
  remove/replace/download, version/status, Submit solution, and locked explanation.

**Gate:** repeated uploads cannot exceed three files/25 MiB; oversized/malformed files
fail clearly; other student/teacher cannot download; replacement failure preserves
old file; upload versus the shared submission-freeze helper cannot mutate a locked
revision (the full activation race is tested in Phase 5); no executable code or
archive path escapes; private file URL behavior verified separately if credentials
and test storage are available.

### Phase 5: Attempt/grant persistence and recovery APIs

**Files:** attempt service/repository/controller, ticket service, student/result routes,
Prisma constraints/repair/reconciliation, policy tests. Voice flag stays off.

- P5.1 Apply additive attempt/lease/accounting/snapshot schema and repair tooling.
- P5.2 Implement reserve/activate methods as separate domain operations, grant
  selection, technical-retry rule, unique live attempt, and monotonic numbering.
- P5.3 Implement safe status GET, POST ticket, explicit takeover, end, retake grant/
  revoke, and manual primary selection. Active resume check precedes new-attempt
  requirements. Never issue a ticket for terminal/other-owner/removed-member state.
- P5.4 Implement reconciliation for expired reservations/leases; fake-clock tests
  include original due time during an already-active session.
- P5.5 Persist exact submission/assignment snapshot at activation; validate snapshot
  before the interview rather than allowing missing context into model prompts.

**Gate:** double reserve/start gives one live attempt/slot; preflight/reservation
consumes nothing; version change invalidates reservation; resume keeps time; retake
after original due date works on LOCKED solution; abandonment consumes; qualifying
server failure refunds once; completed attempts never reopen; prior completion and
primary selection survive later retake expiration.

### Phase 6: Complete assignment voice interview

**Files:** socket modules, assignment interviewer/question-plan service, useInterviewVoice,
preflight/interview/completion pages, device helpers/worklet, integration/browser tests.

- P6.1 Implement validated protocol, origin/start timeout, serialized control handling,
  PCM limits, heartbeat/backpressure, lease/epoch ownership and cancellation.
- P6.2 Wire activation and persistence, sequence/turn idempotency, snapshots, seeded
  question plan, bounded progress, structured decision and deterministic fallback.
- P6.3 Implement provider orchestration with per-operation timeout, one bounded retry
  policy, persisted pending question, replay after reconnect, and answer recovery.
- P6.4 Implement server time limit/silence policy: repeat a question once after a
  configurable idle period (for example 30 seconds), then wait while the absolute
  session deadline remains enforced. Never invent silent-user transcripts.
- P6.5 Implement closing ack transaction/outbox interface and explicit completion/
  abandonment/failure. Until phase 7 dispatcher ships, outbox remains durable.
- P6.6 Build preflight with permission/device choices/calibration/real speaker test;
  start reserve only after readiness. Create actual reusable playback path in a
  gesture and handle autoplay failure without consuming a successful interview.
- P6.7 Build focused room/current text/real mic level/time/Finish answer/End confirm/
  reconnect; full cleanup; no end-on-unmount. Build safe completion route.
- P6.8 Browser test full flow using fake providers but real HTTP/DB/WebSocket and
  fake microphone. Add human hardware/Urdu quality checks to optional smoke suite.

**Gate:** a student completes an assignment-based voice session; every turn persists
once; final ack precedes success; refresh replays same question; partial PCM loss
asks for repeat; stale second tab cannot mutate; silence/long answer/provider failure
is bounded; output actually plays and failure is visible; all resources released.
Enable only in test/staging configuration until phase 7 and privacy tests pass.

### Phase 7: Durable evaluation and operations

**Files:** queue/outbox/worker/reconciliation, evaluation service/schema, retry endpoint,
package scripts, worker integration tests.

- P7.1 Implement transactional completion outbox and leased dispatcher using installed
  pg-boss API; ensure no silent gap between completed interview and queued evaluation.
- P7.2 Implement worker schema/evidence validation, generation fencing, bounded
  retries, PROCESSING lease recovery, READY/FAILED persistence.
- P7.3 Implement teacher retry, safe failure codes, and queued/processing/failed UI
  data without rerunning interview or changing selected primary attempt.
- P7.4 Add worker startup/shutdown/readiness and operational counters/logs.

**Gate:** process crash after completion before enqueue eventually evaluates; duplicate
jobs do not duplicate/overwrite READY; stale worker cannot overwrite newer retry;
missing/foreign evidence and objectives rejected; zero-answer evidence handled
honestly; student cannot read/retry evaluation; queue outage preserves pending work.

### Phase 8: Complete teacher/student interface and visual verification

**Files:** dashboard/classroom/roster/editor, new AssignmentResults/AttemptDetail,
student pages, Query APIs/hooks, shared UI, browser tests. Follow every screen in
DESIGN.md, not just the dashboard.

- P8.1 Finish teacher dashboard/classroom/roster action states, invitation copy/rotate,
  approved roster counts and usable active-member removal.
- P8.2 Mount results route and change publish redirect to it. Build search/filter/
  pagination, clear states, and no automatic primary attempt.
- P8.3 Build transcript/evaluation review with evidence links that focus real
  messages; snapshot file downloads; retake dialog and primary selection.
- P8.4 Finish student dashboard/list/detail/submission flow with derived next actions,
  independent retake window, resume, completed status, no stored assessment data.
- P8.5 Complete all page error/loading/empty/permission states. Check navigation,
  actual button effects, long content, and role-specific data fetching.
- P8.6 Inspect screenshots at 1440×900, 1280×720, 768×1024, 390×844 and 360px width.
  Verify Urdu/English rendering, contrast, keyboard, reduced motion and 200% zoom.
- P8.7 Fix visual defects in the browser. Save synthetic-content screenshots and a
  short acceptance checklist under artifacts/ui for the implementation report.

**Gate:** full teacher/student journey is attractive and usable across viewports;
all visible controls work; published editor is genuinely read-only; teacher results
are available; students never fetch hidden assessment objects; errors show recovery
rather than infinite loaders or blank pages.

### Phase 9: Cleanup, deployment readiness, and documentation

**Files:** app/index/config, deployment docs/env examples, package scripts, stale
legacy routes/controllers/services/hooks/assets, frontend imports/build output.

- P9.1 Finish rate limits, per-user connection cap, health/readiness, allowed origins,
  graceful shutdown, structured logs, retention/deletion operational process.
- P9.2 Remove old CV/Realtime/Gemini entry points after equivalent flow tests pass.
  Keep old data tables. Remove empty AI files/unused helpers/test protocol utilities
  and dependencies only after rg confirms no active imports.
- P9.3 Remove unused Redux/Base UI/shadcn/Gemini/Octokit only when their import graph
  proves unused. Keep the chosen Chakra/Tailwind split. Do not wholesale upgrade.
- P9.4 Measure production route bundles after lazy loading. Target initial JS under
  200 KB gzip where practical, and avoid single chunks over 500 KB minified. If
  remaining Chakra/provider cost exceeds the target, document measured reason and
  smallest follow-up; do not hide warnings by raising the threshold.
- P9.5 Update README for actual classroom flow, all env vars, migrations, worker,
  websocket proxy/HTTPS, test commands, flags, backup and rollback procedure.
- P9.6 Execute release acceptance matrix with synthetic accounts and staging-only
  credentials. Keep real provider/device checks separate and explicitly report
  any not run. Enable production only through the normal release authorization.

**Gate:** build/typecheck/lint/tests pass; deployment commands use existing scripts;
no student transcript endpoints or active legacy protocol; no secret logs; migrations
rehearsed; API/worker shutdown recovers safely; known limitations recorded accurately.

## 13. Verification strategy and required test matrix

### 13.1 Test infrastructure

Use server node:test + existing tsx for units/integration; client Vitest/Testing
Library for reducers/hooks/forms; Playwright for browser flows. Add npm scripts
for these suites instead of relying on a shell glob that misses nested files.

Integration uses a dedicated TEST_DATABASE_URL, migrations, and synthetic fixture
identities. Refuse to run reset/cleanup if it equals the application DATABASE_URL
or lacks an explicit test database marker/configuration. Database cleanup must be
scoped to the disposable test database. Fake identity verification maps fixture
tokens to fixture users; it must not disable domain authorization. Production
startup must never enable fake providers through a public header/query parameter.

Fixtures: teacher A/B; student A/B/C; active/pending/removed memberships; one
unconfirmed OAuth user; draft, future, open, overdue, closed assignments; readable
and textless PDFs; source text; safe and malicious archives; submitted/locked
solutions; active/completed/failed attempts; eligible/future/revoked retake grants.
No real student data or API keys in fixtures/screenshots.

Use an injectable clock, controllable provider promises, two independent database
transactions, and barriers to reproduce concurrency. Avoid flaky real-time sleeps.
Audio fixtures should be generated synthetic PCM or appropriately licensed speech.
Tests of socket persistence must use the real repository, unlike the current suite
that disables persistence when AI is stubbed.

### 13.2 Acceptance matrix

| Test ID | Scenario | Required observable outcome | Phase |
|---|---|---|---|
| T01 | Interviews flag false | Attempt POST fails safely; no rows/locks/slot consumption | 0 |
| T02 | Student/teacher requests another classroom/attempt/file | 403/404, no private fields/download URL | 1 |
| T03 | Student classroom list/detail | No draft assignment/rubric/blueprint/hash/evaluation recursively | 1 |
| T04 | Membership removed | Reads/writes/tickets/downloads denied; historical teacher view retained | 1 |
| T05 | Metadata role changed after onboarding | Established application role unchanged | 1 |
| T06 | Approve versus cancel/reject | Exactly one final pending transition; membership consistent | 1 |
| T07 | GET assignments before/after deadline | Correct derived status, no database mutation | 1 |
| T08 | Login/OAuth/signup from invite | Returns safely to same invite after auth/onboarding | 2 |
| T09 | /user/me error or account switch | Retry shown; no indefinite loader or prior account cache | 2 |
| T10 | Save title after rubric generation | Blueprint remains intact, no dummy rubric insertion | 3 |
| T11 | Publish incomplete/unreviewed/invalid draft | Field errors; no participants/grants/publication | 3 |
| T12 | Generate/edit against published assignment | Rejected before changing content | 3 |
| T13 | Slow generation races draft edit/publish | Conditional save conflicts; no overwrite | 3 |
| T14 | Due-only/target-only PATCH | Merged schedule/duration validated | 3 |
| T15 | Concurrent publish / roster approval | Single coherent snapshot and one original grant per student | 3 |
| T16 | Repeated uploads and replacements | Aggregate three files/25 MiB enforced across requests | 4 |
| T17 | Traversal/nested archive/binary fake source | Rejected; no execution/path escape/provider exposure | 4 |
| T18 | Upload succeeds, DB commit fails | Staged object removed or durable cleanup pending | 4 |
| T19 | LOCKED submit/edit/remove/upload | Denied; immutable files/revision unchanged | 4 |
| T20 | Upload/edit races activation | Exactly one revision wins; activated snapshot cannot mutate | 4,5 |
| T21 | Permission denied/preflight refresh | No attempt consumed or submission locked | 5,6 |
| T22 | Duplicate reserve/start | One live attempt and consumed slot, monotonic numbering | 5 |
| T23 | Active resume after original due time | Allowed within own clock; no reset or new slot | 5 |
| T24 | Retake after original due time | New attempt from LOCKED snapshot; original retained | 5 |
| T25 | First eligible grant exhausted, second retake available | Selects valid remaining grant deterministically | 5 |
| T26 | Early exit vs technical failure before/after answer | Correct distinct status/accounting; at most one refund | 5 |
| T27 | Expired unused retake after prior completion | Student remains completed; prior primary unchanged | 5 |
| T28 | Wrong/expired/reused ticket and invalid Origin | Connection rejected before AI/DB attempt activation | 6 |
| T29 | Duplicate socket / explicit takeover | Old epoch cannot append/ack/complete after ownership transfer | 6 |
| T30 | Normal audio loop | PCM/WAV rate correct; transcript persisted once; mic gated through playback | 6 |
| T31 | Stale/duplicate/wrong audio ack | Cannot advance another question or complete twice | 6 |
| T32 | TTS empty/decode/play rejection | Visible recoverable/terminal error; no fake audio ack | 6 |
| T33 | Refresh during question/after saved answer | Same pending question replay or continuation; no duplicate transcript | 6 |
| T34 | Network loss during unsaved PCM | Prompt repeat, no fabricated transcript; resume clock preserved | 6 |
| T35 | No speech/long speech/slow provider | Bounded buffers, turn and absolute session timeout | 6 |
| T36 | Completion event lost after DB commit | Safe status GET yields completed screen | 6 |
| T37 | Closing ack races disconnect/duplicate event | One completion/outbox; no later FAILED overwrite | 6,7 |
| T38 | Process crash after completion before enqueue | Durable outbox eventually produces evaluation | 7 |
| T39 | Duplicate job / expired worker lease / newer retry | READY stored once per generation; stale writes rejected | 7 |
| T40 | Missing/foreign objectives or evidence references | Invalid evaluation rejected; no invented READY result | 7 |
| T41 | No candidate evidence | Insufficient result with empty evidence reason, never competence claim | 7 |
| T42 | Student attempts evaluation/transcript/retry API | Denied regardless of hidden frontend controls | 7,8 |
| T43 | Teacher selects primary from different participant/incomplete attempt | Rejected; valid selection audited; no automatic selection | 8 |
| T44 | Full teacher/student browser journey | Real HTTP/DB/socket, fake external providers, working results and retake | 8 |
| T45 | Viewports/keyboard/Urdu/200% zoom/reduced motion | No clipped content, focus trap, role leak, or inaccessible control | 8 |
| T46 | Fresh and existing-schema migration | Preserved data and constraints; repair script idempotent | 5,9 |
| T47 | Server/worker shutdown and restart | Leases/outbox recover, no double-active processing or lost completion | 9 |
| T48 | Logs/build artifacts | No credentials/audio/private transcript in logs or committed artifacts | 9 |

### 13.3 Commands and reporting

Existing baseline commands:

```bash
cd server
npm run typecheck
npm test
```

```bash
cd client
npm run build
npm run lint
node --test tests/micProcessor.test.mjs
```

Add and document scripts during implementation:

```text
server: test:unit, test:integration, worker:dev, worker:start
client: test, test:run, test:e2e
```

Do not claim these scripts exist before adding them. `server npm run build` runs
Prisma generation and needs correctly configured development environment. Validate
Prisma and rehearse migrations with dedicated test config. Keep real AI/Cloudinary/
physical-audio checks separate from default CI because they need external accounts
and may incur usage. Report exactly which were run and which remain unverified.

Final implementation report includes passed gates, failing/unrun checks, synthetic
UI screenshots, measured bundle sizes, migrations added, environment changes,
feature-flag setting, and known limitations. A software audio test cannot prove
physical speaker routing or transcription quality for every Urdu/English speaker.

## 14. Configuration, operational limits, and release procedure

### 14.1 Environment contract

Write complete server/.env.example and client/.env.example with placeholders only.
Do not replace existing actual .env files. Existing names must remain compatible.

| Variable | Scope/use |
|---|---|
| PORT | Server HTTP/WS port, default 3000 |
| DATABASE_URL | Application Postgres connection |
| DIRECT_URL | Migration/direct Postgres connection |
| TEST_DATABASE_URL | Explicit isolated test database |
| SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY | Server token verification configuration |
| OPENAI_API_KEY | Server-only provider credential |
| OPENAI_STT_MODEL, OPENAI_INTERVIEW_MODEL, OPENAI_TTS_MODEL | Preserve current configured model choices |
| OPENAI_EVALUATION_MODEL | Optional evaluator override; otherwise configured interviewer |
| QUEUE_DATABASE_URL | Optional direct/session-compatible worker connection; default to DATABASE_URL only after compatibility is verified |
| CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET | Server-only private file storage |
| CLIENT_ORIGINS | Explicit comma-separated HTTP/WS allowed origins |
| ASSIGNMENT_INTERVIEWS_ENABLED | False until classroom flow verified |
| ENABLE_LEGACY_CV | False by default; removed after cutover |
| NODE_ENV, LOG_LEVEL | Safe operational behavior |
| VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY | Public client configuration |
| VITE_API_URL, VITE_INTERVIEW_WS_URL | Optional explicit endpoints; local proxy remains supported |

Separate API/worker/test capability validation. Worker does not need browser
configuration; app tests can inject providers without real provider keys. Expose
only boolean capability flags to clients, not server env values. Prefer same-origin
API/WS proxy in production and HTTPS/WSS for microphone operation. Support SPA
history fallback for every mounted route and proxy WebSocket upgrades/timeouts.

Verify pg-boss connection/pooling requirements against the installed package and
the actual database deployment. Do not assume a transaction-pool URL is equivalent
to a direct/session connection. Use the dedicated queue URL where required without
printing its credentials; document queue schema permissions and worker concurrency.

### 14.2 Limits and observability

Initial configurable limits: one active interview per user and participant; five
unauthenticated WS connections per IP; ten-second start timeout; 60 ordinary API
requests/minute/user, 20 upload requests/hour/user, five blueprint generations/hour/
teacher, and 30 ticket requests/minute/user. Tune after observing real usage and
avoid throttling the binary audio stream as ordinary HTTP requests. Distributed
limits must share state if more than one API instance is deployed; an in-memory
counter is not a production-wide quota.

Record requestId, event type, safe status/error code, latency, bytes, queue lag,
retry count, and provider usage when available. Keep personal content out of logs.
Track p50/p95 transcription/question/TTS latency, completion rate, reconnection
rate, failed evaluations, pending outbox age, and audio buffer pressure. Establish
actual latency baselines before making performance promises or switching providers.

Liveness verifies process responsiveness; readiness verifies required DB/schema
and capability configuration. Worker readiness exposes queue/DB health internally.
On shutdown stop accepting starts, notify/disconnect gracefully with resumable
state, abort bounded in-flight operations safely, release leases, and drain worker
claims within a timeout. The queue/outbox must survive the process.

### 14.3 Storage, retention, and historical secrets

Add a documented retention/export/deletion process appropriate to the institution.
Do not activate automatic irreversible deletion with an invented retention period.
Provide a dry-run administrative cleanup/export tool with explicit scoped targets,
audit entries, and protection for referenced immutable attempts. The selected
retention policy is an operational setting to establish before real institutional
use; it does not block building the rest of this plan.

The old plan records a historical Cloudinary secret exposure. This chat's audit
did not verify the current credential's exposure/rotation status. Preserve a release
check to verify rotation through the owner's normal credential process; never
repeat a secret or assert that current credentials are exposed without evidence.

### 14.4 Rollout and rollback

1. Deploy additive schema and safe API with interview feature flag off.
2. Run scoped repair/migration rehearsal and integration tests; deploy UI with
   capability-aware unavailable state and working teacher/student non-voice flows.
3. Deploy worker/outbox/reconciliation; confirm readiness before enabling starts.
4. Enable staging interview flow for synthetic accounts; pass T01–T48 as applicable.
5. Perform optional real hardware/provider/storage smoke checks and record results.
6. Enable actual-user starts through the normal deployment authorization.
7. For rollback, turn off NEW starts and keep status/read/recovery endpoints plus
   worker running. Do not strand existing attempts by disabling their resume.
8. Roll back application binaries only to a version compatible with additive schema;
   do not revert migrations by dropping new data. Preserve pending outbox/jobs.

## 15. Explicit scope boundaries and remaining external validation

Included: authorization fixes, complete classroom lifecycle, safe files, assignment
voice interview, bounded reconnect, evidence-based asynchronous evaluation, retakes,
manual primary selection, all teacher/student screens, responsive design, testing,
configuration, and operational runbook.

Deferred: CV practice product, student transcript/history/grades, audio recording,
video/proctoring, automatic numerical grading, plagiarism detection, repository
execution/cloning, OCR, streaming STT/TTS, full UI translation, bulk retake UI,
advanced analytics, and teacher-reopened new solution revisions for retakes.

Implementation must validate actual provider model availability in the configured
account, Cloudinary raw/private download behavior, real Urdu/English transcription,
Safari/mobile/browser support, and physical headset routing. Tests using fakes
cannot establish those facts. These checks must be reported honestly, while the
core deterministic implementation proceeds independently.

## 16. Progress checklist and handoff prompt

Every box is intentionally unchecked. Writing this plan does not implement a fix.
Use phase task IDs in progress notes. Do not mark a phase complete while its gate
fails or a required screen is still a placeholder.

- [ ] Phase 0: capability gates, safe baseline, test harness
- [ ] Phase 1: canonical identity, resource authorization, policy, roster
- [ ] Phase 2: design system, app shell, authentication, query lifecycle
- [ ] Phase 3: revisioned drafts, reviewed blueprint, immutable publication/editor
- [ ] Phase 4: private file lifecycle, bounded extraction, submission UI
- [ ] Phase 5: reservations, activation, immutable snapshots, grants/resume
- [ ] Phase 6: complete assignment voice session, preflight/recovery/completion UI
- [ ] Phase 7: durable outbox, evaluation worker, retries/reconciliation
- [ ] Phase 8: teacher results/review and all responsive screen acceptance
- [ ] Phase 9: cleanup, operations, complete docs and release validation

Use this prompt to begin implementation:

> Read IMPLEMENTATION_PLAN.md, PRODUCT.md, and DESIGN.md completely. Read the
> current-state notice at the top of PROJECT_CONTEXT.md; its older CV sections are
> historical. Implement this plan in order, beginning with Phase 0. Reuse the
> existing project and the defined policy decisions. The user has delegated routine
> implementation and design choices; do not repeatedly ask about them. Complete
> each phase's behavior, UI, and acceptance tests before moving on. Keep the
> interview capability off until the required end-to-end and evaluation gates
> pass. Preserve existing data and credentials. Use an isolated test database and
> fake external providers for deterministic tests without bypassing authorization.
> Update the checklist and report task IDs, files, checks, blockers, and the next
> task as you progress. Do not stop at scaffolding, static screens, or a successful
> build. Do not deploy or claim external checks passed unless actually performed.
