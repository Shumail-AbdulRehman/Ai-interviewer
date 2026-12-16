> HISTORICAL ARCHIVE — superseded by the oral-assessment refactor on 2026-09-26. This file describes the previous product, not current requirements. Original relative links were written for the repository root.

# AI Interviewer: implemented flow, architecture, and gaps

Audit date: **2026-09-26**.

This document preserves the source-based explanation requested by the user. It is
intended to let another AI model or engineer understand the project without this chat.
It describes the implementation inspected on the audit date, not a proposed architecture.
No application changes were made as part of preparing this document.

## 1. How to use this document

- **Implemented** means the behavior is present in the inspected source. It does not
  automatically mean the behavior has passed a real deployment test.
- **Prompt instruction** means the model is asked to behave a certain way. It is not
  a guarantee that every response obeys that instruction.
- **Code-level risk** means the source supports a possible failure, but the failure
  has not necessarily been reproduced in a live session.
- **Unverified** means this audit did not establish the behavior through integration
  or real hardware/provider testing.
- Source links are relative to the repository root. Function names are supplied
  where useful because line numbers change as the project evolves.
- Re-read the linked source before implementing a fix. Do not treat historical
  context, design intentions, this audit, or an existing test as proof that a later
  version of the application behaves identically.
- Do not expose `.env` contents, credentials, student files, or transcripts when
  investigating. Only selected non-secret configuration values were inspected here.

### Evidence recorded during this audit

| Check | Result |
|---|---|
| `cd server && npm test` | 37 tests passed |
| `cd server && npm run test:integration` | One suite skipped: `TEST_DATABASE_URL` is unset |
| Real microphone/provider interview | Not run during this audit |
| Cloudinary upload/download/delete round trip | Not run during this audit |
| Production environment/process state | Not established |

Some tests exercise fake providers and protocol behavior. Passing them does not
establish assessment quality, database concurrency safety, real audio reliability,
or deployment readiness.

## 2. Product and overall flow

The active application provides assignment-based oral assessment:

1. A teacher creates a classroom and approves students.
2. The teacher uploads an assignment-question PDF.
3. AI generates a draft blueprint containing learning objectives and rubric criteria.
4. The teacher edits, reviews, and publishes the assignment.
5. Students upload and submit their solutions.
6. Eligible students complete voice interviews grounded in the assignment and solution.
7. A separate evaluation process assesses the saved transcript against the frozen rubric.
8. Teachers inspect findings, cited answers, transcripts, and submitted files.

```mermaid
flowchart TD
    T[Teacher uploads assignment PDF] --> P[Extract selectable text]
    P --> B[Generate objectives and rubric]
    B --> R[Teacher edits and reviews]
    R --> A[Publish assignment]
    A --> S[Student submits solution files]
    S --> X[Extract solution text]
    X --> I[Voice interview]
    I --> M[Persist questions and answers]
    M --> Q[Completion transaction and evaluation outbox]
    Q --> E[Worker evaluates transcript against frozen rubric]
    E --> V[Teacher reviews findings and evidence]
```

Older CV interview code remains in the repository. The classroom application is the
active frontend. Legacy CV backend functionality has a separate feature flag. Do not
mistake legacy prompts, hooks, or unused modules for the active assignment pipeline.

Sources: [frontend routes](client/src/main.tsx), [HTTP application](server/src/app.ts),
[server and WebSocket routing](server/src/index.ts).

## 3. Component responsibilities

| Component | Responsibility | Entry point |
|---|---|---|
| React frontend | Teacher/student pages, forms, microphone, playback | `client/src/main.tsx` |
| Express API | Authentication, permissions, classrooms, assignments, submissions, attempts | `server/src/app.ts` |
| Assignment WebSocket handler | Live session, audio transport, turn processing | `server/src/websocket/assignment.socket.ts` |
| Supabase Auth | Validate authentication identity | `server/src/middlewares/auth.middleware.ts` |
| PostgreSQL and Prisma | Durable product records | `server/prisma/schema.prisma` |
| Cloudinary | Private assignment and solution assets | `server/src/services/cloudinary.service.ts` |
| OpenAI calls | Blueprint generation, STT, questions, TTS, evaluation | Individual services below |
| Separate worker | Queue processing, recovery, asset cleanup | `server/src/jobs/worker.ts` |

The API and worker are separate processes. Starting the API alone does not run the
evaluation worker. Worker commands are `npm run worker:dev` and
`npm run worker:start` from `server/`.

## 4. Authentication, roles, and classroom access

The frontend supplies a Supabase bearer token. The backend validates it with
`supabase.auth.getUser`, upserts the local user, and reads the stored account role and
role-confirmation state. Initial account-role metadata can seed the local role;
subsequent authentication updates the email rather than repeatedly replacing the role.

Authorization is resource-specific:

- Teacher classroom actions require active teacher membership in that classroom.
- Student assignment access requires assignment participation and active student membership.
- Teacher attempt, transcript, and evaluation access requires teacher membership in
  the attempt's classroom.

Teachers create classrooms, share invitations, review join requests, and manage the
roster. Publishing creates assignment participants and original interview access grants
for current active students. Additional students can be explicitly added later.

Sources: [authentication](server/src/middlewares/auth.middleware.ts),
[authorization](server/src/middlewares/authorization.middleware.ts),
[classrooms](server/src/controllers/classroom.controller.ts),
[users/onboarding](server/src/controllers/user.controller.ts),
[`publishAssignment` and `addParticipants`](server/src/controllers/assignment.controller.ts).

## 5. Assignment PDF processing and rubric generation

### 5.1 PDF upload and extraction

The teacher uploads one PDF of at most 10 MB. The server checks the PDF signature,
extracts selectable text with `pdf-parse`, rejects an empty extraction, and stores
up to 30,000 characters of extracted material text.

**OCR is not implemented.** An image-only scanned PDF may have no usable text.

Sources: [`uploadAssignmentPdf`](server/src/controllers/assignment.controller.ts),
[`extractResumeText`—also used for assignment PDFs](server/src/utils/resume.utils.ts).

### 5.2 Blueprint generation input and output

`generateAssignmentBlueprint` sends the first 24,000 characters of PDF text to the
configured interview model. The separate assignment title/instructions are not
included in this generation call.

The response contains:

| Part | Fields |
|---|---|
| Learning objective | Stable ID, label, description, weight, required flag, required-evidence items |
| Rubric criterion | Objective ID, demonstrated, partial, insufficient-evidence descriptions |
| Question tracks | Implementation, debugging, edge-case, testing, tradeoff |

Generation uses a strict JSON schema and local validation. Local constraints include:

- 1–10 objectives with unique IDs.
- Weights of 1–10.
- 1–8 required-evidence items per objective.
- Exactly one criterion per objective, with valid objective references.
- Unique question tracks and case-insensitively unique evidence items per objective.

If the first output fails parsing/validation, one repair request is made using the
reference and invalid output. A second invalid output results in a visible failure.

The prompt asks for observable, fair criteria and prohibits judging accent, language
choice, fluency, or confidence. These are prompt instructions; schema validation
does not establish educational validity, fairness, or completeness.

Sources: [generation](server/src/services/assignmentBlueprint.service.ts),
[canonical blueprint validation](server/src/services/assignmentBlueprintPolicy.service.ts).

### 5.3 Teacher review, revisions, and publication

The teacher can edit the blueprint. Draft saves use expected-version checks.
Changing the draft invalidates the prior rubric review. Replacing or deleting the
PDF clears the blueprint and review.

Publishing requires valid material, a valid rubric/blueprint, review of the current
revision, a valid future due time, and at least one approved student. Publication
creates participant records and original access grants with one attempt each.

Published assignments are immutable through normal editing. The backend suggests
cloning for changes, but a complete clone workflow is not implemented.

Sources: [`updateAssignment`, `reviewBlueprint`, `publishAssignment`](server/src/controllers/assignment.controller.ts),
[editor](client/src/pages/teacher/AssignmentEditor.tsx).

## 6. Student solution upload and processing

### 6.1 Limits and supported content

- At most three solution files.
- At most 10 MB per file and 25 MB total.
- Supported types include PDF, DOCX, ZIP, text, and selected source-code extensions.
- Extension checks, filename checks, and selected signature/content checks reject
  unsupported or unsafe uploads.

Text extraction reads PDF selectable text, DOCX document XML, UTF-8 source/text,
and supported text entries in ZIP archives. ZIP extraction limits include 50 entries,
2 MB per entry, 8 MB total expanded size, and a compression-ratio check. Unsafe paths,
encrypted entries, and symbolic links are rejected. Extracted text is bounded.

**Uploaded programs are not executed, compiled, or tested.** The interview uses
extracted text. A repository URL is metadata passed as text; the active assignment
path does not clone or crawl that repository.

Sources: [submission controller](server/src/controllers/student.controller.ts),
[solution extraction](server/src/services/solutionExtraction.service.ts).

### 6.2 Versioning and locking

```text
DRAFT -> SUBMITTED -> LOCKED
```

Editing a submitted solution returns it to draft, increments its version, and
requires resubmission. Activation locks the solution. Retakes use the existing
locked solution under the current policy.

The activation snapshot combines up to 12,000 extracted characters from each file,
capped at 30,000 overall. Question generation further caps solution context at
10,000 characters. These are character caps, not token counts or retrieval results.

Sources: [submission mutations](server/src/controllers/student.controller.ts),
[activation snapshots](server/src/services/attemptActivation.service.ts),
[question context](server/src/services/assignmentInterviewer.service.ts).

## 7. Preflight, reservation, and activation

### 7.1 Browser audio preparation

Preflight requests microphone access, enumerates devices, calibrates input, and
offers a speaker test. These checks do not themselves activate the interview.
Browser support for microphone access, AudioContext, AudioWorklet, and WebSocket is
required. Speaker-test playback is a technical check, not proof of human audibility.

Sources: [student interview page](client/src/pages/student/Interview.tsx),
[voice hook](client/src/hooks/useAssignmentInterviewVoice.ts).

### 7.2 Reservation

The server checks membership, published assignment state, submitted assets, available
access window, attempt allowance, and existing live interviews. An eligible reservation
creates an attempt and a single-use ticket.

- Reservation lifetime: up to five minutes, bounded by the grant closing time.
- Ticket lifetime: up to 60 seconds.
- Ticket contents are hashed for storage.
- A reserved attempt does not yet consume the attempt allowance.

Source: [`reserveAssignmentAttempt`](server/src/services/attemptReservation.service.ts).

### 7.3 Activation

On the socket start event, the server consumes the ticket, rechecks eligibility,
locks the submission, consumes the slot, starts the clock, and freezes snapshots.

The assignment snapshot includes the revision, rubric, blueprint, language, durations,
material text and hash. The submission snapshot includes version, repository URL,
file identifiers/hashes/sizes, and extracted solution context.

Socket ownership uses a socket ID, lease, and incrementing epoch. Conditional
mutations reject an old socket after ownership changes.

Source: [`activateAssignmentAttempt`](server/src/services/attemptActivation.service.ts).

## 8. How interview questions are selected

### 8.1 Server authority versus model wording

The server selects an action (`ASK`, `DEPTH_NUDGE`, or `CLOSE`) and objective. The
model writes the wording. Model output cannot change the selected action/objective.

Objective order is deterministically shuffled using the attempt seed. Progress is
rebuilt from durable messages. The policy first probes objectives without answers,
then revisits the objective with the fewest recorded answers.

A recorded answer marks an objective as `PROBED`; answer length is not persisted as
proof of technical understanding.

Sources: `deriveInterviewProgress`, `chooseInterviewAction`, and
`validateInterviewDecision` in [assignment interviewer](server/src/services/assignmentInterviewer.service.ts).

### 8.2 Exact context provided to the model

| Input | Character cap where applicable |
|---|---|
| Assignment title | Existing validated title |
| Instructions | 4,000 |
| Assignment material text | 10,000 |
| Extracted solution context | 10,000 |
| Repository URL | Passed as metadata |
| Objectives | Parsed objective list |
| Target objective and its rubric criterion | Selected by server |
| Required action | Selected by server |
| Latest student answer | 2,000 |
| Progress | Objective order, answer references, coverage, and related metadata |

**The complete earlier question-and-answer transcript is not included in the question
generation request.** The service has access to saved messages, but the constructed
model reference includes only the latest answer's text and progress metadata.

The prompt requests one short, concrete question, grounded in the assignment and
solution, in English or Pakistani Urdu with English software terms. It prohibits
teaching, hints, answers, grading, and praise. References are labelled untrusted data.

There are up to two generation attempts sharing a 15-second abort deadline. Invalid
or unavailable generation falls back to a deterministic objective-grounded question.
Fallback wording is English. The generated spoken text is limited to 500 characters.

Source: `generateAssignmentDecision` in
[assignment interviewer](server/src/services/assignmentInterviewer.service.ts).

## 9. Follow-up questions when an answer is unclear

**Implemented, with a simple heuristic rather than reliable semantic diagnosis.**

| Latest answer | Turn-handling classification |
|---|---|
| Starts with one of several recognized uncertainty phrases | `UNCERTAIN` |
| Fewer than 8 whitespace-separated words | `TOO_SHORT` |
| 8–19 words | `VAGUE` |
| At least 20 words | `SUFFICIENT` |

If the answer is not classified sufficient and the objective has not had a depth
nudge, the server requests a follow-up for the same objective. There is at most one
explicit depth nudge per objective. That objective may still be revisited by normal
question scheduling later.

Consequences:

- A short correct answer may receive another probe.
- A long incorrect or unclear answer may avoid the explicit nudge.
- Uncertainty detection recognizes only a small set of opening phrases.
- There is no dedicated semantic contradiction detector.

The model returns `answerDepth`, `coverage`, evidence sequences, and a reason, but
those model judgments do not control the next server-selected action. The saved
progress used by the pipeline is derived from messages and deterministic rules.

Source: `depth`, `chooseInterviewAction`, and `generateAssignmentDecision` in
[assignment interviewer](server/src/services/assignmentInterviewer.service.ts).

## 10. Speech pipeline: microphone to answer to spoken question

```mermaid
sequenceDiagram
    participant Student
    participant Browser
    participant Server
    participant STT as Transcription provider
    participant LLM as Question model
    participant TTS as Speech provider
    Student->>Browser: Speaks
    Browser->>Server: speech.start and PCM chunks
    Browser->>Server: speech.end
    Server->>STT: Complete answer as WAV
    STT-->>Server: Transcript
    Server->>Server: Persist student answer
    Server-->>Browser: user.transcript
    Server->>LLM: Context and selected objective/action
    LLM-->>Server: Question decision
    Server->>Server: Persist question
    Server-->>Browser: assistant.text
    Server->>TTS: Question text
    TTS-->>Server: Complete MP3
    Server-->>Browser: Audio metadata and binary MP3
    Browser->>Student: Play question
    Browser->>Server: assistant.audio.played
    Server-->>Browser: LISTENING
```

### 10.1 Capture and encoding

The browser requests mono audio with echo cancellation, noise suppression, and
automatic gain control. The AudioWorklet converts Float32 samples into signed
16-bit little-endian PCM in approximately 20 ms chunks. It also calculates RMS
loudness. The actual browser sample rate is sent to the server.

Source: [microphone worklet](client/public/mic-processor.js).

### 10.2 Transcription

The server buffers the answer in memory, wraps PCM in a WAV header, and calls STT
after the turn ends. The service returns a complete transcript, not partial live text.
The transcript is saved before the next question is requested.

`OPENAI_STT_MODEL` falls back to the literal string `gpt-transcribe`. The request
always supplies `language: "ur"`; it does not currently follow the assignment's
English language setting. The prompt requests Urdu script and English technical terms.

Sources: [STT](server/src/services/stt.service.ts), [WAV helper](server/src/utils/wav.ts),
`finishTurn` in [assignment socket](server/src/websocket/assignment.socket.ts).

### 10.3 Speech synthesis and playback

`OPENAI_TTS_MODEL` falls back to `gpt-4o-mini-tts`, with voice `marin`. The prompt
requests natural Pakistani Urdu pronunciation and English technical terms.

The server obtains the entire MP3 before sending it. The browser matches its binary
payload with audio metadata and plays it. Saved question text is delivered before
synthesis finishes, so text can appear before the spoken question begins.

Sources: [TTS](server/src/services/tts.service.ts), `speak` in
[assignment socket](server/src/websocket/assignment.socket.ts),
`playAssistant` in [voice hook](client/src/hooks/useAssignmentInterviewVoice.ts).

## 11. Turn detection in detail

The active path uses browser-side loudness thresholds. It does not use a semantic
end-of-turn model or neural voice-activity detector.

### Calibration

The browser samples 100 chunks, approximately two seconds, and computes:

```text
threshold = clamp(mean RMS loudness * 3, 0.005, 0.03)
```

It also checks whether peak input is sufficiently above a minimum and the mean.
This is a simple detectable-input check, not a robust speech classifier.

### Speech start

Three consecutive chunks at or above the threshold trigger speech start, roughly
60 ms. A pre-roll buffer retains the preceding 15 chunks, approximately 300 ms,
to help preserve the beginning of the first word. The browser creates a turn ID,
sends `speech.start`, then sends the buffered and subsequent PCM.

### Speech end

Below-threshold chunks accumulate silence time; a louder chunk resets it. After
1,500 ms of silence, the browser sends `speech.end` and switches to waiting.
The **Finish answer** action sends the same event immediately for an active turn.

### Server limits

The server can force processing at two minutes per answer or 20 MB buffered PCM.
It validates turn IDs and PCM frame alignment. It accepts answer audio only in the
appropriate session state.

### Limitations

A thinking pause longer than 1.5 seconds can end an answer. Noise can trigger speech
or prevent silence detection. Calibration conditions can produce an unsuitable
threshold. The system cannot infer from silence whether a thought is complete.

Sources: `onChunk` and `finishAnswer` in
[voice hook](client/src/hooks/useAssignmentInterviewVoice.ts),
`VOICE_LIMITS` and socket events in [assignment socket](server/src/websocket/assignment.socket.ts).

## 12. Playback acknowledgement and microphone gating

The browser disables interview microphone capture during generation and playback.
After the audio element finishes, it sends the question sequence and audio ID in
`assistant.audio.played`. The server verifies the pending audio, records the
acknowledgement, and permits listening.

This avoids recording the AI output as the student's answer and prevents answering
before the question has finished. Spoken interruption/barge-in is not supported.
Playback failures expose retry/reconnect behavior; the microphone must not be opened
early to hide a playback error.

Sources: [voice hook](client/src/hooks/useAssignmentInterviewVoice.ts),
[assignment socket](server/src/websocket/assignment.socket.ts).

## 13. Response latency

The pipeline is largely sequential:

```text
silence detection + STT + answer persistence + question generation
+ question persistence + full TTS + transfer/playback startup
```

The first question skips STT but still needs generation and synthesis. Finish answer
can avoid waiting for silence detection. Early question text improves perceived
responsiveness without changing audio gating.

`INTERVIEW_TIMING_LOGS=true` logs durations for transcription, question generation,
and speech synthesis without answer content. No measured end-to-end latency was
established during this source audit. No streaming STT or streamed TTS playback is
implemented in the active assignment path.

Source: `logStage`, `ask`, `speak`, and `finishTurn` in
[assignment socket](server/src/websocket/assignment.socket.ts).

## 14. Interview ending and recovery

### 14.1 Stopping policy

The server closes at the maximum configured duration. Earlier closure can occur when:

1. Every objective has been probed.
2. Every required objective has at least two saved student answers.
3. Elapsed time is at least `max(8, targetDurationMinutes - 2)` minutes.

If the required-objective list is empty, the implementation uses all objectives for
the two-answer condition. Defaults are target 10 and maximum 15 minutes, subject to
assignment validation and configuration.

Answer count is a coverage heuristic, not proof of understanding. The separately
defined `shouldCloseInterview` helper is not the active socket's stopping policy;
the active path calls `generateAssignmentDecision` and `chooseInterviewAction`.

Sources: [question policy](server/src/services/assignmentInterviewer.service.ts),
[assignment schema](server/src/schemas/platform.schema.ts),
[socket closing](server/src/websocket/assignment.socket.ts).

### 14.2 Completion versus early exit

Normal completion persists a closing message, waits for its playback acknowledgement,
and commits completion and evaluation handoff together.

Explicit early exit marks an activated attempt `ABANDONED`; cancelling an unactivated
reservation marks it `CANCELLED`. The normal evaluator processes completed attempts,
so early exit does not automatically yield a normal completed assessment.

Sources: [end endpoint](server/src/controllers/studentAttempt.controller.ts),
[completion transaction](server/src/services/evaluationOutbox.service.ts).

### 14.3 Recovery

Saved messages survive reconnection. Expiring tickets, socket leases, and increasing
epochs control ownership. A pending unacknowledged question can be synthesized and
played again. Resume windows are generally up to about two minutes and constrained
by status and deadlines; this is not unlimited pause/resume.

Unpersisted audio or an answer still being processed is not guaranteed to survive a
disconnect. An acknowledged question is not always resent as text on refresh: the
socket may simply enter listening, and the student status endpoint contains no
question/answer text.

Sources: [activation/resume](server/src/services/attemptActivation.service.ts),
[student attempt endpoints](server/src/controllers/studentAttempt.controller.ts),
[socket startup recovery](server/src/websocket/assignment.socket.ts).

## 15. Evaluation pipeline and evidence rules

### 15.1 Durable queue handoff

Completion atomically marks the attempt completed, creates a queued evaluation, and
creates an outbox event. A separate worker dispatches events to a PostgreSQL-backed
`pg-boss` queue and processes evaluations. The worker also sweeps for recovery and
asset deletion work, with a periodic sweep every 30 seconds.

Sources: [completion/outbox](server/src/services/evaluationOutbox.service.ts),
[dispatcher](server/src/jobs/outboxDispatcher.ts), [worker](server/src/jobs/worker.ts).

### 15.2 Actual evaluator input

The evaluator receives the frozen rubric and blueprint, question plan/progress, and
the saved transcript with numbered interviewer/student messages.

**It does not directly receive the extracted submission code or PDF material text.**
The worker checks snapshots exist, but passes the rubric/blueprint and transcript to
the evaluation service. It assesses the spoken explanation against the rubric;
it does not independently execute or verify the submitted program.

Source: `processEvaluationJob` in [evaluation worker](server/src/jobs/evaluation.worker.ts).

### 15.3 Output and intended assessment rules

| Field | Meaning |
|---|---|
| Overall level | `DEMONSTRATED`, `PARTIAL`, or `INSUFFICIENT_EVIDENCE` |
| Confidence | Model-generated `HIGH`, `MEDIUM`, or `LOW` |
| Dimensions | One finding per objective with level, summary, and evidence references |
| Evidence references | Student message sequence numbers |
| No-evidence reason | Explicit rationale when an objective has no cited answer |
| Additional findings | Strengths, missing concepts, misconceptions, manual-review flags |

The prompt tells the evaluator to ignore accent, pauses, fluency, language choice,
and confidence of delivery, and prohibits numeric grading and cheating accusations.
There is no implemented numeric grade or deterministic weighted-score calculation.
The confidence label is not a calibrated statistical probability.

Sources: [evaluation service](server/src/services/evaluation.service.ts),
[output schema](server/src/schemas/evaluation.schema.ts).

### 15.4 Validation and retries

The server requires exactly the expected objectives, rejects references to missing
or interviewer messages, requires student evidence for demonstrated/partial findings,
and requires insufficient-evidence classification plus a reason when evidence is empty.

These checks establish structural consistency and valid reference targets. They do
not independently establish that a cited answer semantically supports a finding.

There is one model repair attempt for invalid output. Transient processing failures
can receive up to three worker processing attempts, with delayed retries. Invalid
evaluation output after service repair is terminal for that generation. Teachers can
request a new generation for a failed evaluation. Processing leases and conditional
updates prevent stale jobs from replacing newer results.

Sources: `validateEvaluationResult` and `evaluateAssignmentInterview` in
[evaluation service](server/src/services/evaluation.service.ts),
[worker retry policy](server/src/jobs/evaluation.worker.ts),
[`retryEvaluation`](server/src/services/evaluationOutbox.service.ts).

## 16. Teacher review and retakes

Teachers can inspect findings, transcripts, evidence anchors, frozen objective labels,
and snapshot files. They can grant a new retake access window and select a completed
attempt as primary. Retakes preserve earlier attempts and use the locked submission.

Students do not receive the teacher's full saved transcript or evaluation through the
active student endpoints. Live question/answer text is a separate session feature.

Sources: [results controller](server/src/controllers/result.controller.ts),
[result routes](server/src/routes/result.route.ts),
[teacher attempt page](client/src/pages/teacher/AttemptDetail.tsx),
[teacher results page](client/src/pages/teacher/AssignmentResults.tsx).

## 17. Persistence, private files, and operational boundaries

PostgreSQL holds users, classrooms, memberships, join requests, assignments,
participants, submissions, asset metadata, access grants, attempts, tickets,
messages, evaluations, outbox events, and audit records.

Cloudinary holds private raw files. Authorized endpoints create signed download URLs
with five-minute expiry. Staged upload and deletion-operation records support cleanup
and retry rather than assuming every external storage operation succeeds atomically.

The active interview code does not persist audio recordings. Audio is handled in
browser/server memory and sent to providers as required. This describes application
storage, not provider-side retention policy.

Rate limits and WebSocket admission counts are process-local. Default WebSocket
admission permits four simultaneous connections per IP, 200 total per process, and
12 upgrade starts per minute per IP. Shared campus NAT and multiple API instances
require operational review. Database readiness does not verify provider, storage,
or worker health.

Sources: [database schema](server/prisma/schema.prisma),
[private file service](server/src/services/cloudinary.service.ts),
[asset operations](server/src/services/assetOperations.service.ts),
[operational middleware](server/src/middlewares/operational.middleware.ts),
[health routes](server/src/app.ts).

## 18. Configuration observations and stale documents

Selected local non-secret values observed on 2026-09-26:

| Setting | Observation |
|---|---|
| `ASSIGNMENT_INTERVIEWS_ENABLED` | Local `.env` says `true`; code default is `false` |
| `INTERVIEW_TIMING_LOGS` | Local `.env` says `true` |
| `OPENAI_STT_MODEL` | Local `.env` says `gpt-transcribe` |
| `OPENAI_INTERVIEW_MODEL` | Local `.env` says `gpt-5.6-luna` |
| Evaluation model | Service uses evaluation override, then interview override, then its fallback |
| TTS model | Service uses override or `gpt-4o-mini-tts` |

These are local-file observations and source defaults. Inherited environment
variables, already running processes, and deployed environments can differ. Model
strings here describe configuration, not a claim about external provider availability.

Older status/context documents still say the UI redesign is pending and describe an
earlier disabled interview flag. Active frontend files contain redesign changes.
Do not copy those old claims as current runtime facts. Migration status was not
rechecked as part of this explanatory audit; verify it directly before integration
work rather than relying on old prose.

Source: [environment schema](server/src/config/env.ts) and model services linked above.

## 19. Gaps and risks register

The identifiers below are stable references for follow-up analysis. Suggested
priorities express engineering judgment; they do not represent measured incident rates.

| ID | Priority | Finding | Evidence / consequence |
|---|---|---|---|
| G01 | High | Conflicting deadline grace periods | Socket can allow 120 seconds after deadline for final answer processing; recovery worker can abandon `IN_PROGRESS` after 30 seconds. Potential race, not live-reproduced. |
| G02 | High | Limited question conversation memory | Question reference contains latest answer text, not full prior Q/A. Earlier claims and repeated questions may be missed. |
| G03 | High | Heuristic clarification | Word count and a few uncertainty prefixes trigger one nudge; no reliable semantic misunderstanding detector. |
| G04 | Medium | Tracks not wired into scheduling | Reservation hardcodes implementation/debugging/edge-case; reconstructed current track uses first mode, without a working rotation of teacher-selected tracks. |
| G05 | Medium | Objective weights have no deterministic scheduling/scoring role | Weight metadata is present but does not guarantee proportional questioning or a calculated weighted result. |
| G06 | High | Evaluator lacks direct solution/material text | Final model assesses transcript and rubric without independently checking uploaded code or PDF context. |
| G07 | High | Evidence checks are structural | Valid cited USER sequence does not prove semantic support for a conclusion. |
| G08 | Medium | Confidence is uncalibrated | HIGH/MEDIUM/LOW is model output; no teacher-agreement benchmark was established by this audit. |
| G09 | Medium | STT language mismatch | Transcription always requests Urdu even for English assignments. |
| G10 | Medium | Inconsistent language on fallback/closure | Fallback questions and closing wording are English. |
| G11 | Medium | Noise/pause sensitivity | RMS detection and 1.5-second silence cannot identify semantic turn completion. |
| G12 | Medium | Sequential audio latency | Full-answer STT and full-question MP3 synthesis; no streaming pipeline. |
| G13 | Medium | Partial-answer durability | Unpersisted audio/processing can be lost on disconnect. |
| G14 | Medium | Incomplete refreshed text restoration | Already acknowledged questions can resume listening without restoring question text. |
| G15 | Medium | Context truncation and no OCR | Later portions of material/source can be excluded; scanned PDF support absent. |
| G16 | Medium | No repository ingestion or code execution | URL is metadata and solution files are read as text; no independent runtime verification. |
| G17 | Low | Clone workflow missing | Published edit error recommends cloning without a complete clone implementation. |
| G18 | Medium | Operational limits | Process-local quotas, four sockets per IP, and readiness only checking DB. |
| G19 | High | Integration evidence incomplete | Database suite skipped; real audio/provider/storage flow unverified in this audit. |
| G20 | Low | Stale handoff prose | Old documents can mislead subsequent models about UI/flag/migration state. |

### G01 source details

Compare `finishTurn` and append finalization checks in
[assignment.socket.ts](server/src/websocket/assignment.socket.ts) with
`FINALIZATION_MS = 30_000` and the `IN_PROGRESS` sweep in
[attemptReconciliation.ts](server/src/jobs/attemptReconciliation.ts).
The recovery time-limit branch does not require the socket to be inactive. A worker
sweep may therefore abandon an attempt whose socket is still processing within its
longer grace period. Reproduce with controlled timing and an isolated database before
claiming a runtime failure or a verified fix.

### G02–G05 source details

Compare `depth`, `deriveInterviewProgress`, `chooseInterviewAction`, and the `reference`
object in [assignmentInterviewer.service.ts](server/src/services/assignmentInterviewer.service.ts)
with the hardcoded `questionModes` in
[attemptReservation.service.ts](server/src/services/attemptReservation.service.ts).

### G06–G08 source details

Compare the arguments passed by [evaluation.worker.ts](server/src/jobs/evaluation.worker.ts)
with [evaluation.service.ts](server/src/services/evaluation.service.ts) and
[evaluation.schema.ts](server/src/schemas/evaluation.schema.ts).

## 20. Intentional boundaries versus defects

Do not automatically implement every absent capability as a bug fix.

- Teacher-only results, no numeric grades, and no cheating accusations are intentional
  assessment boundaries in the current product.
- No persisted audio recordings is intentional application behavior.
- Early exit being incomplete is distinct from a normal completed interview.
- No spoken interruption and complete-turn audio processing are current architecture
  choices; changing them requires an explicit scope and latency/reliability design.
- Adding student results, code execution, repository ingestion, or OCR changes product
  scope and security/operational requirements.

Read [PRODUCT.md](PRODUCT.md) before proposing scope changes. Preserve existing role
checks, immutable snapshots, attempt consumption rules, playback acknowledgements,
and epoch ownership when fixing demonstrated issues.

## 21. Recommended next steps

1. Reproduce and resolve G01's deadline/recovery race with a shared policy.
2. Include relevant previous questions and answers in question-generation context.
3. Introduce validated semantic clarification decisions while keeping server authority.
4. Wire teacher-selected tracks into actual scheduling; define the role of weights.
5. Make STT language and fallback/closing language follow assignment configuration.
6. Improve evaluator grounding and benchmark findings against teacher-reviewed examples.
7. Run database, private-storage, and real audio/provider integration checks.
8. Reconcile stale status/context documents with direct checks of the current source
   and deployment, without treating a UI fixture or model-generated report as proof.

These are recommendations, not implemented changes in this audit.

## 22. Copyable handoff for another AI model

> Read PROJECT_FLOW_AND_IMPLEMENTATION_AUDIT.md first. Treat it as a dated source
> audit, not an unconditional description of the current deployment. Trace the
> linked active assignment code before making claims. Separate implemented behavior,
> model prompt intentions, tested behavior, code-level risks, and unverified runtime
> assumptions. In particular, inspect G01–G09 and G14. Do not confuse legacy CV modules
> with the classroom interview path. Do not assume the AI uses the full conversation,
> runs submitted code, fetches repositories, semantically validates evidence, or
> calculates weighted grades. Reproduce suspected bugs with appropriate isolated
> tests; preserve permissions, snapshots, lifecycle rules, and playback gating. Report
> exactly what you verified and what remains unverified. Never expose credentials or
> real student data. Follow the user's requested scope; this document alone is not
> authorization to change product policy or run destructive integration operations.
