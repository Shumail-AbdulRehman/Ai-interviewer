# AI Interviewer: current oral-assessment implementation

Updated **2026-09-26**, during the viva refactor. This replaces the pre-refactor audit, archived at [docs/archive/PROJECT_FLOW_AND_IMPLEMENTATION_AUDIT_2026-09-26_pre_viva.md](docs/archive/PROJECT_FLOW_AND_IMPLEMENTATION_AUDIT_2026-09-26_pre_viva.md).

Treat this as a dated source description, not proof of production behavior. Current code, migrations and executed tests remain authoritative. Do not infer real provider accuracy from mocked outputs. Verification results are maintained in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) and [docs/VIVA_REFACTOR_REPORT.md](docs/VIVA_REFACTOR_REPORT.md).

## 1. Product and architecture

```mermaid
flowchart TD
    T[Teacher creates classroom] --> M[Approves student membership]
    M --> A[Assignment title, instructions and PDF]
    A --> P[AI assessment plan]
    P --> R[Teacher edits and reviews]
    R --> U[Publish assignment and access grants]
    U --> I[Student starts voice viva before start deadline]
    I --> X[Persist numbered questions and answers]
    X --> Q[Completion transaction and evaluation outbox]
    Q --> E[Background evaluator: objective scores and evidence]
    E --> S[Backend computes overall score]
    S --> V[Student feedback and teacher evidence review]
```

There is no student solution upload or solution-grounded interview. React handles the workspace and browser audio; Express handles authorization and product APIs; WebSocket handles live interview transport; PostgreSQL/Prisma persist records; a separate pg-boss worker handles evaluation and reconciliation. Supabase validates identity and Cloudinary stores private assignment PDFs.

Sources: [app routes](server/src/app.ts), [worker](server/src/jobs/worker.ts), [Prisma schema](server/prisma/schema.prisma), [frontend routes](client/src/main.tsx).

## 2. Authentication and classroom permissions

The backend verifies bearer tokens with Supabase, associates local user records and enforces role/membership checks. Teacher operations require authorization for that classroom; student assignment/attempt/result access requires ownership and allowed membership. Frontend visibility is not the authorization boundary. Classroom requests, approvals, roster and participants remain.

Sources: [authentication](server/src/middlewares/auth.middleware.ts), [authorization](server/src/middlewares/authorization.middleware.ts), [classrooms](server/src/controllers/classroom.controller.ts), [student attempts/results](server/src/controllers/studentAttempt.controller.ts).

## 3. Assignment PDF and assessment-plan generation

Teacher PDFs retain signature/size checking, private storage and selectable-text extraction. Empty/unextractable PDFs fail clearly. There is no OCR. The generated plan receives title, teacher instructions (bounded to 8,000 characters), and PDF text (bounded to 24,000 characters).

A plan has 4–7 objectives with unique IDs. Every objective contains a title, description and 2–6 distinct expected-knowledge items. Weights, required flags, evidence-level paragraphs and question tracks are absent. Structured model output is validated locally; one repair attempt is allowed. Validation proves shape/count/reference properties, not educational quality.

Sources: [assignment controller](server/src/controllers/assignment.controller.ts), [PDF extraction](server/src/utils/resume.utils.ts), [plan generator](server/src/services/assignmentBlueprint.service.ts), [plan validation](server/src/services/assignmentBlueprintPolicy.service.ts).

## 4. Editing, review and publication

Teachers edit title/instructions/PDF, start deadline, target/max duration and objectives. Draft writes use version/revision checking. Changes invalidate prior review; replacing assignment material invalidates its plan. Publication checks reviewed current plan, material text, future deadline, valid durations and active approved students. Publication creates participants and original grants with one attempt. Published assignments remain immutable.

Sources: [assignment controller](server/src/controllers/assignment.controller.ts), [request schemas](server/src/schemas/platform.schema.ts), [teacher editor](client/src/pages/teacher/AssignmentEditor.tsx).

## 5. Deadline policy and retakes

`dueAt` limits **activation of new interviews**. A reservation does not extend this deadline. The comparison is strict: `now < dueAt`, further bounded by the original grant's window. Retake grants use their explicitly granted student-specific close time, permitting starts after the original due time.

After activation, `finishBy = startedAt + maxDurationMinutes`. Passing assignment due time cannot terminate an already activated interview. Shared policy defines a 30-second technical finalization grace and a normally two-minute reconnect window bounded by the session deadline. This grace does not permit new questions. Retakes preserve earlier attempts and do not edit the assignment deadline.

Sources: [shared policy](server/src/services/interviewPolicy.service.ts), [reservation](server/src/services/attemptReservation.service.ts), [activation](server/src/services/attemptActivation.service.ts), [reconciliation](server/src/jobs/attemptReconciliation.ts), [retake controller](server/src/controllers/result.controller.ts).

## 6. Reservation and activation

Reservation checks authentication/membership, assignment participant/published state, open start window, allowance and conflicting live attempts. It issues an expiring reservation and short-lived single-use ticket, storing only the ticket hash.

Activation rechecks eligibility and consumes the ticket/allowance transactionally. It preserves socket ownership, ID, lease and epoch fencing. Version 2 context freezes assignment ID/revision, title, instructions, assessment plan, PDF reference/hash/text, durations and language policy. No submission is locked or snapshotted.

Sources: [reservation](server/src/services/attemptReservation.service.ts), [activation](server/src/services/attemptActivation.service.ts), [snapshot parser](server/src/services/assignmentInterviewer.service.ts).

## 7. Semantic understanding and objective progress

After a persisted answer, the question service analyzes it against its actual question, selected objective/expected knowledge, assignment context, recent conversation and progress. Structured output contains:

- `understanding`: STRONG, ADEQUATE, PARTIAL, WEAK or NO_EVIDENCE.
- Confidence metadata, covered/missing concepts and misconceptions.
- Recommended FOLLOW_UP, NEXT_OBJECTIVE or CLARIFY action.

These are navigation observations, not final grades. The model cannot select arbitrary objectives/actions. Answer word count is not used as an understanding proxy. Invalid analysis receives one repair attempt; unrepaired/unavailable analysis becomes conservative NO_EVIDENCE/CLARIFY, not positive evidence.

Persisted attempt progress stores validated analyses tied to USER message sequences/objectives. Reconstruction derives questions asked, evidence IDs, latest understanding, covered/unresolved concepts and follow-up counts. Reconnect can reuse saved analysis. The final turn at maximum duration may skip live analysis to prioritize deadline finalization; its persisted text still reaches final evaluation.

Source: [interviewer and semantic policy](server/src/services/assignmentInterviewer.service.ts).

## 8. Adaptive questions and memory

The server selects the next action/objective. Insufficient or mistaken answers can receive focused probes. After three consecutive questions on one objective, it moves on. Fresh objectives are prioritized; weaker objectives can later be revisited. A strong/adequate answer moves onward unless a misconception remains.

Question generation receives frozen assignment context, the full lightweight plan, selected objective, progress, latest semantic analysis and up to the last 12 messages (approximately six Q/A turns), each bounded to 2,000 characters. For a new answer, one structured model response supplies its analysis and candidate questions for the server's possible next actions; the server validates the analysis and selects the authoritative action. The live PDF reference is a deterministic, objective-relevant extract bounded to 6,000 characters. Final evaluation retains the full bounded material. The first question is broad but technical; later questions should use the student's actual answer. Exact repeated questions are rejected; semantic repetition is constrained by the prompt, not guaranteed impossible.

Prompts require a single short question, no teaching/hints, no internal objective IDs or grading discussion, and conversational Pakistani Urdu with English technical terms. Output action/objective must match server authority. Failed question generation uses bilingual objective-grounded fallback questions.

Source: [interviewer service](server/src/services/assignmentInterviewer.service.ts).

## 9. Stopping and completion

Maximum duration closes the interview regardless of evidence. Earlier completion requires meaningful semantic evidence for every objective and at least `max(1, targetDuration - 2)` minutes. Weak technical evidence can establish what the student does not understand; simple answer counts cannot establish understanding. Persistent lack of evidence can keep the interview running until maximum duration.

A bilingual closing is persisted and played. Completion/playback acknowledgement and finalization recovery remain tied to the attempt state machine. Completion atomically creates the evaluation/outbox work. Activated early exits remain abandoned attempts rather than successful completion.

Sources: [interviewer policy](server/src/services/assignmentInterviewer.service.ts), [WebSocket lifecycle](server/src/websocket/assignment.socket.ts), [completion/outbox](server/src/services/evaluationOutbox.service.ts), [attempt controller](server/src/controllers/studentAttempt.controller.ts).

## 10. Audio pipeline and turn detection

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Server
    participant STT as Transcription
    participant AI as Interview models
    participant TTS as Speech synthesis
    B->>S: speech.start and PCM chunks
    S->>STT: Forward PCM frames while student speaks
    STT-->>S: Partial transcript
    STT-->>S: VAD committed transcript
    S->>S: Persist USER answer
    S->>AI: Semantic analysis, then server-selected question
    AI-->>S: Validated question
    S->>S: Persist question/progress
    S-->>B: Question text
    S->>TTS: Question text
    TTS-->>S: MP3 chunks
    S-->>B: Audio metadata, chunks and end marker
    B->>S: assistant.audio.played
    S-->>B: Listening permitted
```

The browser requests microphone noise suppression/echo cancellation/automatic gain control and captures mono PCM16 in roughly 20 ms chunks through an AudioWorklet. Calibration collects about two seconds of loudness observations. Three above-threshold chunks trigger speech; a roughly 300 ms pre-roll protects initial sounds. The backend forwards frames to ElevenLabs Scribe v2 Realtime during speech. Its VAD committed transcript ends the turn, normally after 1.2 seconds of silence; the student can explicitly finish sooner. Answer duration and byte limits remain.

Speech onset uses browser loudness; answer end uses ElevenLabs VAD, which detects silence rather than semantic completeness. Thinking pauses and background noise can still affect boundaries. Audio capture is gated while the assistant speaks; there is no spoken interruption. The server validates playback sequence/audio ID before enabling listening.

Sources: [mic processor](client/public/mic-processor.js), [voice hook](client/src/hooks/useAssignmentInterviewVoice.ts), [socket](server/src/websocket/assignment.socket.ts).

## 11. STT, TTS and language fairness

Assignment-interview STT uses ElevenLabs Scribe v2 Realtime with Urdu as the primary language and English as an additional language for code switching and technical terms. The prior OpenAI batch STT remains for the legacy CV flow. TTS now streams MP3 chunks through the backend WebSocket; the browser uses MediaSource where available and waits for the complete MP3 otherwise. Playback acknowledgement remains gated on the audio ending. TTS retains a calm conversational Pakistani voice policy and English technical vocabulary. Fallback/closing messages follow the same bilingual direction.

Semantic and final-evaluation prompts explicitly exclude accent, pronunciation, grammar, fluency, confidence, hesitation and code switching from assessment. Tests verify these instructions and local request/output handling. They cannot prove a provider always transcribes or assesses fairly.

Sources: [realtime STT](server/src/services/elevenLabsRealtimeStt.service.ts), [TTS](server/src/services/tts.service.ts), [language contract tests](server/tests/languagePolicy.test.ts).

## 12. Reconnect and persistence

Tickets, ownership leases and increasing socket epochs prevent stale sessions from persisting answers or taking over another socket. Saved messages and progress drive recovery; pending questions can be replayed, and acknowledged current-question text can be restored. Duplicate answers remain protected by turn/message identity.

Raw audio is not persistently stored. In-flight audio or an answer not yet saved can be lost on disconnection. Application behavior does not establish provider-side retention policies.

Sources: [socket](server/src/websocket/assignment.socket.ts), [attempt endpoints](server/src/controllers/studentAttempt.controller.ts), [voice hook](client/src/hooks/useAssignmentInterviewVoice.ts).

## 13. Final evaluator and deterministic scoring

The background evaluator receives frozen title, instructions (up to 8,000 characters), material (up to 30,000), assessment plan and complete numbered transcript. It does not consume live semantic conclusions as grades.

It returns every objective exactly once with integer score 0–4, a concise reason, student evidence sequences and optional/no-evidence rationale represented as nullable provider output. Scores mean no/fundamentally incorrect evidence, very weak, partial, good and strong understanding. Strengths, weaknesses and misconceptions are concise educational feedback.

Local validation rejects missing/duplicate/foreign objectives, scores outside range, invalid/interviewer evidence, duplicate evidence and unsupported positive scores. A zero with no evidence requires an explanation. The backend computes `round(sum(scores)/(objectiveCount*4)*100)`; provider output cannot contain an overall score. Model confidence is not part of that calculation.

Structured validation cannot prove a cited answer semantically supports a score; teacher review remains important. There is one output repair attempt, plus existing worker retry behavior for transient failures. The worker must run separately from the API.

Sources: [evaluation schema](server/src/schemas/evaluation.schema.ts), [evaluation service](server/src/services/evaluation.service.ts), [worker](server/src/jobs/evaluation.worker.ts), [outbox](server/src/services/evaluationOutbox.service.ts).

## 14. Results and UI

Student results expose the owner's overall score, objective scores/reasons and educational feedback. Teacher results expose scores, objective evidence, corresponding Q/A, full transcript and retake controls within their classroom. Historical qualitative results are not converted into invented percentages. UI remains the academic register/document design with a focused interview room.

Sources: [student endpoint](server/src/controllers/studentAttempt.controller.ts), [teacher endpoint](server/src/controllers/result.controller.ts), [student result](client/src/pages/student/Result.tsx), [teacher results](client/src/pages/teacher/AssignmentResults.tsx), [attempt review](client/src/pages/teacher/AttemptDetail.tsx), [design](DESIGN.md).

## 15. Database cleanup and history

The staged upgrade first introduces assessment plans and archives prior assignments. Once active solution consumers are removed, cleanup archives submissions, solution asset metadata/operations, prior attempt submission context and participant policy in `viva_archive."LegacyRecord"` (outside the active Prisma schema, with PUBLIC access revoked), then drops obsolete active columns/tables/types. It does not delete remote solution files.

The upgrade guard rejects live/reserved attempts; drain them, stop API/worker, back up and stage-test before deployment. Old objective content is converted without invented knowledge. Incompatible published plans need new assignments, and drafts require review. Read-only historical snapshot conversion supports earlier completed attempts.

Sources: [plan migration](server/prisma/migrations/20260926000000_viva_assessment_plan/migration.sql), [archive cleanup migration](server/prisma/migrations/20260926001000_archive_solution_system/migration.sql), [deployment procedure](README.md#existing-database-upgrade).

## 16. Known limitations and verification boundaries

- Real Urdu/English/code-switch STT/TTS accuracy and microphone hardware require live tests.
- Model instructions are not guarantees of pedagogical quality, fairness or perfect semantic judgments.
- Exact-repeat prevention does not eliminate paraphrased repeated questions.
- Context truncation may exclude relevant material from long PDFs.
- No OCR, code execution, repository ingestion, proctoring, ranking or plagiarism detection is included.
- After a committed realtime transcript, one combined semantic-analysis/question request precedes streamed TTS. Provider latency and the 1.2-second default VAD pause can still be noticeable; actual browser timing remains unverified.
- Process-local rate/admission limits are not distributed quotas; multi-instance operation needs deployment-specific consideration.
- Historical archive access/restoration is an operational task, not a product UI feature.
- Fresh isolated migration checks do not substitute for a production-data staging rehearsal.
- Local tests and migration success do not mean any remote deployment has changed.

## 17. Handoff to another model

Read PRODUCT.md and this audit, then inspect current code before edits. Treat docs as dated. Preserve auth/membership, secure tickets, leases/epochs, playback gating, completion/outbox and retake history. Do not reintroduce solution uploads, weighted rubrics, word-count grading or provider-calculated overall scores. Verify deadline activation semantics and evidence validation. Distinguish synthetic/mocked tests, isolated database tests and real provider/hardware evidence. Never expose credentials, real transcripts or hidden model reasoning.
