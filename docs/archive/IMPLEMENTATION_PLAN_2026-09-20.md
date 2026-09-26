# Teacher Assignment Interview Platform: Implementation Plan

## 1. Objective and fixed product decisions

Convert the current individual CV-interview MVP into a classroom-based assignment
understanding platform.

The implementation must support these confirmed rules:

1. A teacher creates a classroom and gets a copyable, revocable invite link with
   a class code.
2. A student using the link may only create a **join request**. They are not a
   member until a teacher accepts the request.
3. A teacher publishes an assignment to an approved classroom roster, with an
   opening time and due time.
4. A student uploads an assignment solution before interviewing. The solution is
   stored privately in Cloudinary and the asset metadata is stored in Postgres.
5. The assignment, approved rubric, and safe extracted submission context ground
   the voice interview. The AI asks equivalent but varied questions for each
   student.
6. A completed transcript is evaluated asynchronously against the rubric.
   Evaluation and full transcripts are visible to teachers only.
7. Students can view their own submitted solution and their assignment/interview
   status, but not their transcript, questions, score, rubric result, or AI
   evaluation.
8. Teachers manually select individual students for retakes. Every retake is a
   new immutable attempt. The teacher chooses which attempt is primary.
9. The intended interview duration is 10 minutes when evidence is strong, with
   deeper probing up to a hard 15-minute maximum when understanding is unclear.
10. Do not restore the removed OpenAI Realtime/WebRTC architecture. Keep the
    existing custom WebSocket, PCM, STT, model, and TTS voice pipeline.

## 2. Security rules that are non-negotiable

- Keep `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and
  `CLOUDINARY_API_SECRET` only in `server/.env` or production secret storage.
  Never use a `VITE_` prefix for them and never return them to the browser.
- The previously exposed Cloudinary secret must be rotated before deployment.
- Store assignment and submission assets as Cloudinary `raw` + `private` assets,
  not publicly delivered `upload` assets. Generate a short-lived download URL
  only after the server has checked the requester is authorized.
- Store a Cloudinary `publicId`, version, resource type, delivery type, filename,
  MIME type, size, and checksum in Postgres. Do not treat a permanent public URL
  as the authorization mechanism.
- All role and ownership checks happen on the server. A hidden UI control is not
  access control.
- Validate all HTTP input and WebSocket event payloads with Zod. Limit strings,
  arrays, files, durations, and pagination values.
- Use a short-lived, one-use WebSocket interview ticket. Do not place a long-lived
  Supabase access token in WebSocket messages.
- Disable transcript, question, TTS-input, email, and user-ID logging in
  production. Use redacted structured logs and request IDs instead.

Cloudinary supports server-side raw-file uploads, private delivery, and
time-limited signed downloads. This is why this plan uses server-side upload and
authorization rather than exposing storage credentials in the client. See the
[Cloudinary upload documentation](https://cloudinary.com/documentation/node_image_and_video_upload)
and its [private-media access documentation](https://cloudinary.com/documentation/control_access_to_media).

## 3. System architecture

```text
React/Vite client
  ├─ Supabase login/session
  ├─ Teacher classroom, roster, assignment, results UI
  ├─ Student assignment, submission, preflight, interview UI
  └─ Persistent WebSocket interview client

Express/TypeScript server
  ├─ Supabase token verification middleware
  ├─ Classroom/roster/assignment/submission HTTP APIs
  ├─ Cloudinary upload and authorized-download service
  ├─ Assignment blueprint and question-plan service
  ├─ WebSocket interview state machine
  ├─ Postgres-backed evaluation worker/queue
  └─ Prisma/Postgres repository layer

OpenAI
  ├─ gpt-transcribe: candidate answer transcription
  ├─ gpt-5.6-luna: assignment-grounded question decisions
  ├─ gpt-4o-mini-tts: interviewer voice
  └─ evaluator model: rubric-only post-interview evaluation

Cloudinary
  └─ private raw assignment/submission files
```

Use Postgres as the source of truth for every deadline, membership, attempt,
transcript, result, and authorization decision. Cloudinary stores file bytes only.
OpenAI has no authority to grant access, determine deadlines, or overwrite data.

## 4. Data model and Prisma migration

Do not overload the current CV-oriented `Interview` table. Add the following new
models first. Keep existing legacy interview records readable until the teacher
flow is complete, then remove obsolete UI/routes in a separate cleanup.

### 4.1 New enums

```prisma
enum ClassroomRole { TEACHER STUDENT }
enum JoinRequestStatus { PENDING APPROVED REJECTED CANCELLED EXPIRED }
enum MembershipStatus { ACTIVE REMOVED }
enum AssignmentStatus { DRAFT PUBLISHED CLOSED ARCHIVED }
enum AssignmentParticipantStatus {
  UPCOMING READY SUBMISSION_REQUIRED INTERVIEW_AVAILABLE
  IN_PROGRESS COMPLETED MISSED RETAKE_AVAILABLE
}
enum AssetOwnerType { ASSIGNMENT SUBMISSION }
enum InterviewAttemptStatus {
  CREATED IN_PROGRESS COMPLETED ABANDONED EXPIRED
  TECHNICAL_FAILURE CANCELLED
}
enum InterviewAccessGrantType { ORIGINAL RETAKE }
enum EvaluationStatus { QUEUED PROCESSING READY FAILED }
enum UnderstandingLevel { DEMONSTRATED PARTIAL INSUFFICIENT_EVIDENCE }
enum PrimaryAttemptSelection { MANUAL }
```

`PrimaryAttemptSelection` has only `MANUAL` because the teacher explicitly chooses
which attempt represents the student. Do not silently select the latest or highest
result.

### 4.2 Core records

#### `Classroom`

| Field | Notes |
|---|---|
| `id` | CUID primary key |
| `ownerId` | teacher who created the class |
| `name`, `courseCode`, `description` | display and course information |
| `timezone` | IANA timezone, default `Asia/Karachi` |
| `joinCodeHash` | SHA-256 hash of the current random code, never the code itself |
| `joinCodeLast4` | teacher-visible confirmation only |
| `joinCodeCreatedAt`, `joinCodeExpiresAt` | supports revocation and expiry |
| `allowJoinRequests` | teacher can temporarily close requests |
| `createdAt`, `updatedAt` | timestamps |

Create an `ACTIVE` `ClassroomMembership` for the owner with role `TEACHER` inside
the same transaction that creates the classroom.

#### `ClassroomMembership`

One row per user per classroom, protected by `@@unique([classroomId, userId])`.

| Field | Notes |
|---|---|
| `classroomId`, `userId` | foreign keys |
| `role` | `TEACHER` or `STUDENT` |
| `status` | `ACTIVE` or `REMOVED` |
| `joinedAt`, `removedAt` | auditable membership history |

Do not add a global role on `User`: a person may teach one classroom and study in
another.

#### `ClassroomJoinRequest`

| Field | Notes |
|---|---|
| `classroomId`, `studentId` | requester and requested classroom |
| `status` | starts `PENDING` |
| `requestedAt`, `reviewedAt`, `reviewedById` | audit fields |
| `note` | optional short request note, maximum 300 characters |

Add `@@unique([classroomId, studentId])`. A rejected request may be changed back
to `PENDING` only when the teacher explicitly allows it or the student submits a
new request after a cooldown.

#### `Assignment`

| Field | Notes |
|---|---|
| `classroomId` | assignment owner boundary |
| `title`, `instructions` | teacher-authored assignment details |
| `version` | starts at 1; published version is immutable |
| `status` | draft/published/closed/archived |
| `opensAt`, `dueAt` | UTC values, displayed in classroom timezone |
| `targetDurationMinutes` | fixed at 10 initially |
| `maxDurationMinutes` | fixed at 15 initially |
| `interviewLanguage` | default `URDU_MIXED`, future English option |
| `rubric` | teacher-approved structured JSON |
| `blueprint` | teacher-approved structured JSON; not client-provided |
| `publishedAt`, `closedAt` | lifecycle fields |

Validate `opensAt < dueAt`, target duration is no more than max duration, and both
are within configured safe bounds.

#### `AssignmentParticipant`

This is the assignment roster snapshot. Create one for each active student when an
assignment is published.

| Field | Notes |
|---|---|
| `assignmentId`, `studentId` | unique pair |
| `status` | derived and persisted user-facing state |
| `submissionRequired` | `true` for this product |
| `primaryAttemptId` | nullable, teacher selects manually |
| `assignedAt`, `completedAt`, `missedAt` | status timestamps |

Late-joining students are not automatically added to a published assignment.
Provide the teacher an explicit “Add students to this assignment” action. This
preserves a stable assessment roster and an audit trail.

#### `StoredAsset`

Use one generic asset table for teacher assignment materials and student solution
files.

| Field | Notes |
|---|---|
| `id`, `ownerType` | `ASSIGNMENT` or `SUBMISSION` |
| `assignmentId` / `submissionId` | exactly one owner relation is present |
| `cloudinaryPublicId`, `cloudinaryVersion` | needed for secure delivery/deletion |
| `resourceType`, `deliveryType` | expected `raw` and `private` |
| `originalFilename`, `mimeType`, `byteSize`, `sha256` | display and validation |
| `extractedText` | nullable, bounded safe text for AI reference |
| `createdAt`, `deletedAt` | soft-delete audit |

#### `AssignmentSubmission`

One current submission per assignment participant.

| Field | Notes |
|---|---|
| `participantId` | unique foreign key |
| `version` | increments when a student replaces files before interview start |
| `status` | `DRAFT`, `SUBMITTED`, `LOCKED`, `REJECTED` |
| `repositoryUrl` | optional validated HTTPS GitHub/GitLab URL, if later enabled |
| `submittedAt`, `lockedAt` | timestamps |

Students may replace their solution while the assignment is open and before their
first interview actually starts. Starting an attempt locks the active submission
version. A retake does not unlock or replace it unless the teacher explicitly
reopens submission editing.

#### `InterviewAccessGrant`

| Field | Notes |
|---|---|
| `participantId` | assignment/student scope |
| `type` | `ORIGINAL` or `RETAKE` |
| `opensAt`, `closesAt` | server-enforced access window |
| `maxAttempts` | original = 1; retake normally = 1 |
| `createdById`, `reason` | teacher audit fields for retakes |
| `revokedAt` | teacher may revoke an unused grant |

Publishing creates one original grant for every assignment participant. A teacher
retake action creates one additional grant per selected student, never changes a
previous grant.

#### `AssignmentInterviewAttempt`

| Field | Notes |
|---|---|
| `participantId`, `grantId`, `attemptNumber` | scope and unique ordering |
| `submissionVersion` | exact solution version being assessed |
| `status` | attempt lifecycle |
| `startedAt`, `endedAt`, `lastActivityAt` | timing and resume handling |
| `questionPlan` | immutable structured plan JSON |
| `currentQuestionSequence` | reconnect/resume state |
| `activeSocketId` | one active socket/tab protection |
| `failureCode` | no microphone, provider outage, disconnect, etc. |

Add `@@unique([participantId, attemptNumber])` and indexes on `status`,
`participantId`, and `grantId`.

#### `AssignmentInterviewMessage`

Use this instead of the legacy message table for new attempts.

| Field | Notes |
|---|---|
| `attemptId`, `sequence` | unique ordered transcript event |
| `role` | `USER` or `ASSISTANT` |
| `content` | transcript/question text |
| `kind` | `OPENING`, `QUESTION`, `DEPTH_NUDGE`, `CLOSING` |
| `createdAt` | timestamp |

Add `@@unique([attemptId, sequence])`. Do not rely only on timestamps for order.

#### `InterviewEvaluation`

One evaluation per completed attempt and rubric version.

| Field | Notes |
|---|---|
| `attemptId` | unique foreign key |
| `status` | queue lifecycle |
| `rubricVersion`, `model`, `promptVersion` | reproducibility |
| `result` | schema-validated JSON only |
| `evaluatedAt`, `failureReason` | operational visibility |

The result must hold rubric dimensions, demonstrated evidence message sequences,
understanding level, strengths, missing concepts, misconceptions, confidence, and
manual-review flags.

#### `AuditLog`

Add append-only records for teacher-sensitive actions: rotating a code, accepting
or rejecting a request, publishing/closing an assignment, changing its roster,
granting/revoking a retake, selecting a primary attempt, and deleting an asset.

### 4.3 Migration order

1. Add all new tables/enums and nullable relations only.
2. Generate Prisma client and typecheck.
3. Deploy server code that uses only new teacher-platform routes.
4. Move the root route to the new role-aware dashboard.
5. After end-to-end validation, delete old CV upload routes, stale Realtime code,
   Gemini dependencies, and legacy client draft code in a separate migration/PR.

Never run a destructive migration that drops existing interviews in the same
release as the new feature.

## 5. Authorization matrix

| Action | Student | Classroom teacher |
|---|---:|---:|
| Request joining via valid code | Yes | No need |
| Approve/reject join request | No | Own classroom only |
| View classroom roster | Own minimal status only | Full own roster |
| Create/edit/publish assignment | No | Own classroom only |
| Upload own solution | Assigned student only | No impersonation |
| View a solution | Own solution only | Student in own classroom only |
| Start/resume interview | Own eligible participant only | No |
| View transcript/evaluation | Never | Student in own classroom only |
| Grant retake/select primary attempt | No | Student in own classroom only |

Write reusable server guards instead of duplicating queries:

```ts
requireAuthenticatedUser(req)
requireActiveMembership({ classroomId, userId, role })
requireClassroomTeacher({ classroomId, userId })
requireAssignmentStudent({ assignmentId, userId })
requireAttemptOwner({ attemptId, userId })
```

Every guard must query Postgres, not accept role/classroom IDs from the client as
proof.

## 6. HTTP API specification

All endpoints require `Authorization: Bearer <Supabase access token>` except auth
callback pages. All responses use `{ data }` for successful results and
`{ error, code }` for failures.

### 6.1 Classroom and joining

```text
POST   /api/classrooms
GET    /api/classrooms
GET    /api/classrooms/:classroomId
PATCH  /api/classrooms/:classroomId
POST   /api/classrooms/:classroomId/join-code/rotate

POST   /api/classrooms/join-requests
GET    /api/classrooms/:classroomId/join-requests
POST   /api/join-requests/:requestId/approve
POST   /api/join-requests/:requestId/reject
POST   /api/join-requests/:requestId/cancel
```

`POST /api/classrooms/join-requests` accepts `{ code, note? }`. Hash the code,
find the non-expired classroom, confirm requests are open, and atomically create
or restore a `PENDING` request. It must not create a membership.

Approving a request runs one transaction: lock request, confirm it is pending,
create or reactivate the student membership, update request to approved, and write
an audit event. Repeat approval returns a stable conflict response rather than
creating duplicate rows.

The invite URL format is:

```text
https://<client-origin>/join/<class-code>
```

The client displays the code but never stores it after a join request is made.
Teachers can rotate it; rotation invalidates all previous links immediately.

### 6.2 Teacher assignments

```text
POST   /api/classrooms/:classroomId/assignments
GET    /api/classrooms/:classroomId/assignments
GET    /api/assignments/:assignmentId
PATCH  /api/assignments/:assignmentId
POST   /api/assignments/:assignmentId/assets
DELETE /api/assets/:assetId
POST   /api/assignments/:assignmentId/blueprint/generate
POST   /api/assignments/:assignmentId/publish
POST   /api/assignments/:assignmentId/participants
POST   /api/assignments/:assignmentId/close
```

The server accepts only teacher-owned data. `publish` validates the rubric,
blueprint, schedule, and at least one participant. It locks the assignment version,
creates participant snapshots and original grants transactionally, then records an
audit event.

### 6.3 Student submissions and work

```text
GET    /api/student/assignments
GET    /api/student/assignments/:assignmentId
POST   /api/student/assignments/:assignmentId/submission/assets
PATCH  /api/student/assignments/:assignmentId/submission
POST   /api/student/assignments/:assignmentId/submission/submit
GET    /api/submissions/:submissionId/assets/:assetId/download
```

The upload endpoint accepts multipart file data, checks ownership/window/status,
checks signature and MIME type, streams it to Cloudinary, then persists metadata.
Do not accept a Cloudinary public ID supplied by the browser as a completed
submission.

MVP upload policy:

- Maximum three files per submission.
- Maximum 25 MB total per submission.
- Allow PDF, ZIP, TXT, MD, DOCX, and common source files.
- Reject executables, HTML/SVG, archives inside archives, path traversal filenames,
  and MIME/extension mismatches.
- Scan/extract only within safe file-count, compressed-size, and text-size limits.
- Store files even when no useful text can be extracted; then use the assignment
  brief and spoken explanation as primary interview context.

Use `cloudinary.uploader.upload_stream` for the server-side raw private upload.
Set a deterministic folder such as
`ai-interviewer/classrooms/<classroomId>/assignments/<assignmentId>/submissions/<submissionId>`
and an unguessable asset public ID. Generate short-lived server-authorized download
links using Cloudinary's private-download helper only after authorization.

### 6.4 Attempts, results, and retakes

```text
POST   /api/student/assignments/:assignmentId/attempts
GET    /api/student/attempts/:attemptId/resume
POST   /api/student/attempts/:attemptId/end

GET    /api/assignments/:assignmentId/results
GET    /api/attempts/:attemptId
GET    /api/attempts/:attemptId/transcript
GET    /api/attempts/:attemptId/evaluation
POST   /api/attempts/:attemptId/select-primary
POST   /api/participants/:participantId/retakes
```

Creating an attempt must atomically verify: active membership, assignment
participant ownership, open grant, due time, submission is submitted, no completed
attempt in the same grant, and no currently active attempt. It snapshots submission
version, creates a distinct question plan, and returns a one-use socket ticket.

The student attempt APIs must never return transcript/evaluation payloads. The
teacher result endpoints must paginate results and fetch one transcript only when
the teacher opens the student attempt detail.

## 7. Assignment blueprint, question plans, and interview prompt

### 7.1 Teacher-approved blueprint

When a teacher presses “Generate interview blueprint,” send only the assignment
instructions and selected extracted assignment material to the model. Treat all
uploaded text as reference data, never instructions.

Require schema-validated output:

```json
{
  "learningObjectives": [
    { "id": "auth-flow", "label": "Authentication flow", "weight": 3 }
  ],
  "requiredEvidence": ["Explain personal implementation choices"],
  "misconceptions": ["Confusing authentication with authorization"],
  "rubricDimensions": [
    { "objectiveId": "auth-flow", "levels": ["demonstrated", "partial", "insufficient"] }
  ],
  "questionTracks": ["implementation", "debugging", "edge-cases", "testing"]
}
```

The UI must let the teacher edit objectives, weights, and rubric text before
publishing. Store the confirmed blueprint with `blueprintVersion`.

### 7.2 Per-attempt question plan

At attempt creation, generate and store a structured plan, not merely a random
prompt. Use a cryptographically random server seed.

```json
{
  "seed": "server-only-random-value",
  "objectiveOrder": ["auth-flow", "validation", "error-handling"],
  "questionModes": ["implementation", "debugging", "edge-case"],
  "coveredObjectiveIds": [],
  "depthNudgesUsed": {},
  "questionFingerprints": [],
  "studentPreviousFingerprints": []
}
```

Rules:

- Every student covers the same weighted objectives, but with distinct ordering,
  wording, examples, and question modes.
- A retake excludes fingerprints used in that student’s previous attempts.
- The model may branch according to the spoken answer but must remain within the
  rubric objective currently being assessed.
- The model may never provide answers, hints, or code solutions.
- Do not use personal data, English fluency, accent, hesitation, or language choice
  as evidence of technical ability.

### 7.3 Turn-level structured response

Replace current free-text `generateQuestion` output with a schema such as:

```json
{
  "action": "ASK | DEPTH_NUDGE | CLOSE",
  "spokenText": "...",
  "objectiveId": "auth-flow",
  "answerDepth": "SUFFICIENT | TOO_SHORT | VAGUE | UNCERTAIN",
  "evidence": ["candidate explained middleware verification"],
  "shouldContinue": true,
  "reason": "Need one edge-case question"
}
```

Validate this on the server. If invalid, retry once with a repair instruction. If
still invalid, use a safe deterministic fallback question based on the current
objective rather than ending the interview.

Interview decision rules:

1. Opening: greet, explain complete answers are welcome and “I do not know” is
   acceptable, then ask one assignment-based question.
2. On short/vague response: give one depth nudge for the objective.
3. On a second insufficient response: record insufficient evidence and move to the
   next objective. Never loop forever.
4. At 8–10 minutes: close only when essential objectives have sufficient evidence.
5. If objective evidence is weak: continue selectively until 15 minutes.
6. At 15 minutes: give a neutral closing after the current answer.
7. The closing never claims that the student explained work clearly.

Send the model only the compact blueprint, safe extracted relevant solution text,
current plan/progress, and recent messages. Do not resend entire files or full
transcripts on every turn.

## 8. WebSocket attempt lifecycle

Refactor `server/src/websocket/interview.socket.ts` into small modules:

```text
server/src/websocket/
  protocol.ts            // Zod event schemas and binary validation
  attemptSession.ts      // state machine and allowed transitions
  audioBuffer.ts         // PCM limits + WAV construction
  interviewOrchestrator.ts // STT, question model, TTS flow
  ticket.ts              // one-time short-lived ticket consumption
  persistence.ts         // attempt/message/status repository
  interview.socket.ts    // WebSocketServer registration only
```

Required client-to-server events:

```json
{ "type": "interview.start", "attemptId": "...", "ticket": "...", "sampleRate": 48000 }
{ "type": "speech.start" }
{ "type": "speech.end" }
{ "type": "assistant.audio.played" }
{ "type": "interview.end" }
```

Required server-to-client events:

```json
{ "type": "state", "state": "LISTENING" }
{ "type": "user.transcript", "text": "...", "sequence": 4 }
{ "type": "assistant.text", "text": "...", "sequence": 5 }
{ "type": "assistant.audio.meta", "mimeType": "audio/mpeg" }
{ "type": "interview.complete", "attemptId": "..." }
{ "type": "error", "code": "...", "message": "...", "retryable": true }
```

State machine:

```text
CREATED -> CONNECTING -> THINKING -> AI_SPEAKING -> LISTENING
LISTENING -> USER_SPEAKING -> THINKING -> AI_SPEAKING -> LISTENING
any active state -> COMPLETING -> COMPLETED
any active state -> ABANDONED | TECHNICAL_FAILURE | EXPIRED
```

Rules:

- Persist every message before emitting its text event.
- Only one socket may own an active attempt. A new authenticated resume connection
  invalidates the old socket.
- On reconnect, load the persisted attempt state. Re-send the current question’s
  text and regenerate its TTS; do not generate a new question or duplicate a
  transcript message.
- A provider outage marks `TECHNICAL_FAILURE`, releases the grant attempt only if
  the failure occurred before a substantive answer. Otherwise preserve the partial
  attempt for teacher review and require teacher retake approval.
- Expected `interview.complete` close must show a completion screen, not a generic
  connection error.
- Add ping/pong heartbeat, `bufferedAmount` guard, stale socket cleanup, origin
  validation, and graceful shutdown.

## 9. Post-interview evaluation worker

Install a Postgres-backed job queue such as `pg-boss`. Add a separate worker
process so evaluation does not block voice sockets:

```text
server/src/jobs/
  queue.ts
  evaluation.worker.ts
server/src/services/
  evaluation.service.ts
  evaluation.schema.ts
```

Completion flow:

```text
attempt completed
→ transaction writes completed status + queues evaluation row
→ enqueue job keyed by attempt ID and rubric version
→ worker loads assignment blueprint, attempt plan, messages, safe submission context
→ model produces schema-validated result
→ save READY evaluation or FAILED evaluation with retry metadata
```

The evaluator output must include per-objective evidence references:

```json
{
  "overallLevel": "PARTIAL",
  "confidence": "MEDIUM",
  "dimensions": [
    {
      "objectiveId": "auth-flow",
      "level": "DEMONSTRATED",
      "evidenceSequences": [4, 8],
      "summary": "Explained the token verification path."
    }
  ],
  "strengths": ["..."],
  "missingConcepts": ["refresh-token expiry"],
  "misconceptions": [],
  "manualReviewFlags": ["Low confidence because answer was incomplete"]
}
```

Reject any result that lacks evidence sequences, contains unexpected fields, or
claims facts absent from the transcript. Retry transient provider errors with
bounded exponential backoff. Never automatically award a numeric grade.

## 10. Frontend routes and UI behavior

### 10.1 Route protection

Replace the current root-only guard with `ProtectedRoute`, preserving the attempted
path in router state. Add `TeacherRoute` and membership-aware loaders/guards where
appropriate. Server authorization remains mandatory.

### 10.2 Required routes

```text
/                         Role-aware dashboard
/join/:classCode          Student join-request page
/classrooms/new           Teacher classroom creation
/classrooms/:id           Teacher classroom overview
/classrooms/:id/roster    Pending requests and active students
/classrooms/:id/assignments/new
/assignments/:id/edit
/assignments/:id/results  Teacher results list
/attempts/:id             Teacher transcript/evaluation detail

/student/assignments
/student/assignments/:id
/student/assignments/:id/submission
/student/interviews/:attemptId
/student/interviews/:attemptId/completed
```

### 10.3 Teacher screens

**Dashboard**: own classrooms, count of pending requests, assignments closing soon,
and evaluations waiting. Avoid exposing student result details in summary cards.

**Classroom overview**: copied invite link/code, rotate-code action, request count,
active roster count, and assignments.

**Roster**: two distinct tabs, `Pending requests` and `Active students`. Teacher
can approve/reject one request at a time, see request time, and remove an active
student. Confirmation is required for removal.

**Assignment wizard**: details → materials → rubric/blueprint → schedule → review
and publish. Explain that publishing locks the assessed assignment version and
creates the participant roster snapshot.

**Results**: paginated student table with submission status, interview state,
attempt count, primary attempt selection, and evaluation status. After due date,
students without a completed attempt display `Did not interview`.

**Attempt detail**: submitted solution links, complete ordered transcript, rubric
evidence, missing concepts, evaluator confidence/flags, and teacher action to mark
this attempt as primary or grant a retake. This view is teacher-only.

### 10.4 Student screens

**Join page**: shows classroom name only after code validation; student presses
“Request to join.” Afterwards, display `Request pending teacher approval`. Do not
reveal the full class roster.

**Assignment list**: title, opening/deadline, and state only. It must not fetch
teacher results, transcripts, or evaluation data.

**Submission page**: upload progress, file list, remove/replace action while
unlocked, submitted/locked status, and signed download of the student’s own file.

**Preflight/interview page**: browser support, selected microphone/speaker,
permission, level meter, selected assignment and submission locked state. The
interview page shows only live conversation necessary to answer; it does not add a
history page afterward.

**Completion page**: “Your interview was submitted.” Link back to assignments.
No transcript or result is rendered.

## 11. Error and edge-case behavior

| Situation | Required behavior |
|---|---|
| Invalid/expired/rotated class code | Do not create request; show neutral invalid-link message |
| Already an active member | Do not create duplicate request; link to student assignments |
| Pending request submitted twice | Return existing pending request, not an error/duplicate |
| Teacher and requester race to cancel/approve | Use transaction/conditional update; one final state only |
| Student joins after assignment publication | Not assigned automatically; teacher adds them explicitly |
| Due time reached before attempt starts | Student cannot start; participant becomes missed |
| Due time reached during started attempt | Allow that attempt to finish up to its max duration |
| No solution submitted | Interview start blocked with submission-required status |
| Student refreshes/disconnects | Resume one active attempt through authenticated ticket; preserve state |
| Student opens second tab | Reject or take over prior socket; never run two attempts |
| Mic permission denied before start | No attempt consumed; student can retry preflight |
| Provider failure before substantive answer | Mark technical failure and preserve access where safe |
| Provider failure after answers | Preserve partial record and ask teacher to grant retake |
| Student remains silent | Give one repeat prompt, then remain listening; do not invent transcript |
| Repeated vague answers | One depth nudge per objective, then mark insufficient evidence and continue |
| Teacher edits published assignment | Reject material/rubric changes; require clone/new version |
| Teacher removes student | Block future access, retain historical records for audit |
| Evaluation fails | Teacher sees `Evaluation pending/failed`; retry without re-running interview |
| Cloudinary asset deleted | Mark file unavailable; do not delete transcript or result |

## 12. File-level implementation map

### Server

```text
server/prisma/schema.prisma
server/prisma/migrations/<timestamp>_teacher_assignment_platform/

server/src/lib/cloudinary.ts
server/src/lib/queue.ts
server/src/lib/prisma.ts

server/src/schemas/classroom.schema.ts
server/src/schemas/assignment.schema.ts
server/src/schemas/submission.schema.ts
server/src/schemas/interview.schema.ts
server/src/schemas/evaluation.schema.ts

server/src/middlewares/auth.middleware.ts
server/src/middlewares/authorization.middleware.ts
server/src/middlewares/upload.middleware.ts

server/src/controllers/classroom.controller.ts
server/src/controllers/joinRequest.controller.ts
server/src/controllers/assignment.controller.ts
server/src/controllers/submission.controller.ts
server/src/controllers/studentAssignment.controller.ts
server/src/controllers/teacherResult.controller.ts
server/src/controllers/attempt.controller.ts

server/src/routes/classroom.route.ts
server/src/routes/joinRequest.route.ts
server/src/routes/assignment.route.ts
server/src/routes/submission.route.ts
server/src/routes/student.route.ts
server/src/routes/result.route.ts

server/src/services/cloudinary.service.ts
server/src/services/assetTextExtraction.service.ts
server/src/services/assignmentBlueprint.service.ts
server/src/services/questionPlan.service.ts
server/src/services/interviewer.service.ts
server/src/services/evaluation.service.ts

server/src/jobs/evaluation.worker.ts
server/src/websocket/*
```

### Client

```text
client/src/routes/ProtectedRoute.tsx
client/src/routes/TeacherRoute.tsx
client/src/routes/StudentRoute.tsx

client/src/pages/Dashboard.tsx
client/src/pages/JoinClassroom.tsx
client/src/pages/teacher/ClassroomCreate.tsx
client/src/pages/teacher/ClassroomOverview.tsx
client/src/pages/teacher/ClassroomRoster.tsx
client/src/pages/teacher/AssignmentEditor.tsx
client/src/pages/teacher/AssignmentResults.tsx
client/src/pages/teacher/AttemptDetail.tsx

client/src/pages/student/Assignments.tsx
client/src/pages/student/AssignmentDetail.tsx
client/src/pages/student/Submission.tsx
client/src/pages/student/Interview.tsx
client/src/pages/student/InterviewComplete.tsx

client/src/api/classrooms.api.ts
client/src/api/assignments.api.ts
client/src/api/submissions.api.ts
client/src/api/attempts.api.ts
client/src/hooks/useClassroom.ts
client/src/hooks/useAssignment.ts
client/src/hooks/useSubmission.ts
client/src/hooks/useInterviewVoice.ts
```

Remove the existing CV upload and old profile-transcript path only after equivalent
student/teacher routes are tested.

## 13. Test plan

### Unit tests

- Class-code hashing, generation, rotation, and expiry.
- Join-request state transitions and duplicate prevention.
- Assignment schedule validation and timezone conversion.
- Participant-status derivation, including missed and retake available states.
- Submission file validation, path traversal rejection, and Cloudinary metadata mapping.
- Question-plan determinism, per-student variation, and retake fingerprint exclusion.
- Structured interviewer/evaluator schema validation and safe fallback behavior.
- Attempt state machine, timing, completion, reconnect, and duplicate socket handling.

### Server integration tests with test Postgres

- A student cannot approve themselves or access another classroom.
- A teacher cannot access another teacher’s assignment, asset, transcript, or result.
- Student API responses never contain transcript/evaluation fields.
- Assignment publication snapshots only active students.
- Student cannot start without an accepted membership, open grant, and locked submission.
- Due-date and active-at-deadline rules are server-enforced.
- Retake creates a new grant/attempt and does not overwrite previous data.
- Cloudinary is mocked; confirm an unauthorized caller never receives a download URL.
- Evaluation jobs are idempotent and retry transient failures.

### Browser end-to-end tests

- Teacher creates class, copies link, sees join request, accepts it.
- Student requests then gains access only after acceptance.
- Teacher creates/publishes assignment; student sees it.
- Student uploads, replaces, submits, and downloads only their own file.
- Student completes mocked interview and reaches completion page without error.
- Teacher sees transcript/evaluation; student does not.
- Deadline produces `Did not interview` for an untouched participant.
- Teacher grants retake and manually selects a primary attempt.
- Refresh/reconnect preserves a valid active interview.

### Manual checks before launch

- Real Urdu/English transcription quality with Pakistani speakers.
- Speaker/headset selection and disconnection recovery.
- Cloudinary private asset cannot be accessed with an unsigned copied URL.
- Teacher result screen is usable with a realistic class size.
- Privacy notice, retention/deletion process, and consent text are approved.

## 14. Delivery phases and definition of done

### Phase 1: Foundation and classroom access

Implement Prisma models, protected routes, classroom creation, code generation,
join request flow, teacher acceptance/rejection, audit logs, and authorization
tests.

**Done when:** an unapproved student cannot view classroom work, and an approved
student can.

### Phase 2: Assignment and submissions

Implement assignment drafts, teacher materials, blueprint/rubric review, publish
snapshot, Cloudinary private uploads, own-file downloads, and submission locking.

**Done when:** the assignment roster and submitted solution version are immutable
once a student starts interviewing.

### Phase 3: Assignment interview attempts

Refactor the WebSocket pipeline to use attempt tickets, assignment plans,
structured question decisions, refresh/reconnect, timing, and proper completion.

**Done when:** a student can complete an assignment-grounded interview without CV
upload or direct access to transcripts afterward.

### Phase 4: Evaluation and teacher results

Implement queue/worker, schema-validated rubric evaluation, paginated result list,
teacher attempt detail, transcript display, primary-attempt selection, and retakes.

**Done when:** teachers can identify demonstrated, partial, and missing
understanding with transcript evidence, while students cannot retrieve those data.

### Phase 5: Production hardening and cleanup

Add rate limits, WebSocket origin/ticket checks, heartbeat, health checks, redacted
logs, privacy controls, retention/delete workflow, full end-to-end tests, and then
remove old CV/Realtime/Gemini code.

**Done when:** all authorization, deadline, retry, file-access, and completion
tests pass; no client bundle includes secrets or obsolete realtime code.

## 15. Lower-model implementation rules

The implementation model should follow these rules on every change:

1. Make one phase at a time. Do not start the next phase until typecheck and tests
   for the current phase pass.
2. Inspect current imports before deleting or renaming files.
3. Use Prisma migrations, never manual database edits.
4. Use explicit Zod schemas for every request/body/event; no `any` payloads.
5. Never put secret values in code, test fixtures, client environment variables,
   console output, or documentation.
6. Write authorization tests alongside each new endpoint.
7. Preserve transcript ordering with a sequence column.
8. Treat assignment/submission text as untrusted reference data in every AI prompt.
9. Do not call the evaluator synchronously from a WebSocket handler.
10. Do not mark a student completed until final assistant audio is acknowledged and
    the attempt completion transaction succeeds.
11. Do not expose teacher-only data in a larger API response “for convenience.”
12. Keep audio ephemeral. Persist transcript text only; never persist microphone
    PCM, TTS MP3, or mixed recording.
