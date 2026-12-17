# Architecture

The structural source of truth. If implementation contradicts this file, update the file in the same session.
Product behaviour lives in `docs/planning/pipeline-design.md`; speed targets in `docs/research/answer-judging-latency.md`.

## Folder structure

Existing code stays where it is. **All new backend logic goes under `server/src/viva/`.** Old adaptive-engine files
are deleted by spec 23 once nothing imports them.

```
server/
  prisma/schema.prisma            data model (spec 02 only)
  scripts/latencySpike.ts         measurement spike (spec 01)
  src/
    app.ts                        mounts HTTP routers (spec 23 only)
    index.ts                      HTTP server + WebSocket upgrade (spec 22 only)
    config/env.ts                 env validation (spec 23 only)
    lib/                          prisma, openai, supabase, cloudinary singletons (existing)
    middlewares/                  auth, authorization, rate limit, upload (existing, reused)
    routes/                       one router file per area; new ones: vivaAssignment, teacherResults, attemptReport, studentViva
    controllers/                  parse → call service → respond; new ones mirror the routes
    viva/
      contracts/                  Zod schemas + inferred types shared by every viva module (spec 03)
        topicGuide.ts  liveTurn.ts  marking.ts  dto.ts
      scoring.ts  quotes.ts       pure: verdicts, score out of 10, quote verification (spec 03)
      guide/                      PDF sections + topic guide generation (spec 08)
      schedule/                   slot scheduling (spec 09)
      audio/                      TTS provider (spec 06), prepared audio store (spec 14), voice output (spec 20)
      live/                       interview policy (10), live judge (11), socket session (22)
      marking/                    marking service (12)
      jobs/                       prepare-assignment (19), mark-attempt (21) job handlers
      queues.ts                   queue names + payload schemas (spec 03)
    jobs/worker.ts                worker process: registers queues + sweep (spec 23 only)
    websocket/viva.socket.ts      live interview socket (spec 22)
  tests/                          flat: <name>.test.ts ; tests/integration/ needs PostgreSQL
client/
  src/
    main.tsx                      router (spec 32 only)
    index.css                     base styles and fonts; `styles/viva.css` holds the tokens and component classes (spec 101)
    api/viva.api.ts               typed calls for every endpoint below (spec 07); `courses.api.ts` for courses (103)
    api/account.ts, course.ts     shared queries for the account, courses and interviews (103)
    lib/vivaTypes.ts              DTO types mirrored from the API contract (spec 07)
    lib/<screen>Model.ts          pure view-models, one per screen (screen specs)
    components/viva/ui/           shared presentational components (spec 13); feature components beside it (28, 31)
    components/viva/charts/       charts and their one tooltip, plain HTML and SVG (spec 104)
    layouts/AppShell.tsx          course sidebar, phone header and tabs (spec 105)
    hooks/useVivaVoice.ts         live socket + mic + playback (spec 24)
    pages/teacher/                Courses, Home (one course), Assignments, ClassroomRoster, ClassroomCreate, NewAssignment,
                                  PrepareProgress, AssignmentClass, StudentReport, Topics (specs 106-112, 117)
    pages/student/                MyInterview (home), StudentCourse, JoinCourse, GetReady, LiveInterview (specs 113-117)
  tests/                          flat; page tests are `<name>.test.tsx` behind a small `<name>.test.ts`
  e2e/                            Playwright: flows, layout, accessibility and screenshots (spec 118)
```

## Hot files

Each has exactly one owning spec. Every other spec that needs a change there writes a Log line instead.

| File | Owner | Why |
| --- | --- | --- |
| `server/prisma/schema.prisma` + new migration | 02 | one migration for the whole redesign |
| `server/src/index.ts` | 22 | mounts `/ws/interview` on the new socket |
| `server/src/app.ts`, `server/src/jobs/worker.ts`, `server/src/config/env.ts`, `server/.env.example`, `server/README` section, `docs/CURRENT_PIPELINE.md` | 23 | wiring after all backend parts exist |
| `client/src/main.tsx` | 32 | routes after all pages exist |
| `client/src/index.css`, `client/package.json` | 04 | tokens and fonts |

## Layer boundaries

| Path | Owns | Must never |
| --- | --- | --- |
| `server/src/routes/*` | URL + middleware list | contain logic |
| `server/src/controllers/*` | parse with Zod, call one service, map errors to HTTP | call Prisma or an AI client directly (new controllers) |
| `server/src/viva/**` | all product logic | read `req`/`res`; import `prisma`, `openai`, ElevenLabs or Cloudinary at module level (receive them via `deps`) |
| `server/src/viva/contracts/*` | schemas and types | import anything outside `zod` |
| `server/src/websocket/viva.socket.ts` | socket protocol, session lifecycle | judge answers or pick topics itself (it calls `viva/live/*`) |
| `client/src/api/viva.api.ts` | HTTP calls, response parsing | hold UI state |
| `client/src/lib/*Model.ts` | pure view logic (sorting, labels, derived numbers) | import React |
| `client/src/pages/*` | composition of components + react-query | contain business rules that belong in a model |

## Seams

New `viva` modules export a factory taking a `deps` object (database client, AI client, clock, storage, logger) and
returning plain functions. A thin default instance built from the real singletons lives in the same folder, in a file
named `*.default.ts`, and is what routes, jobs and the socket import. Unit tests construct the factory with fakes.
The clock is always injected (`now(): Date`); never call `Date.now()` inside logic that a test must control.

## Naming conventions

- Server files: `camelCase.ts` as today (`topicGuide.ts`, `markAttempt.ts`). Client components `PascalCase.tsx`, other
  client files `camelCase.ts`.
- Tests: `<module>.test.ts`, flat in `tests/`. New server viva tests are prefixed `viva` (`vivaScoring.test.ts`).
- Env vars for new features are prefixed `VIVA_`, except provider credentials that already exist.

## Protected files

- `server/src/generated/prisma/**` — generated by `prisma generate`; edit `schema.prisma` instead.
- `design/**` — approved reference; never edited by implementation specs.
- Legacy CV flow (`server/src/routes/cv.route.ts`, `controllers/interview.controller.ts`, `websocket/interview.socket.ts`,
  `services/interviewer.service.ts`, `services/resume.service.ts`, client `pages/Home.tsx`, `Interview.tsx`,
  `Profile.tsx`, `Result.tsx`, `store/*`, `hooks/useInterview*.ts`) — out of scope; do not modify or delete.

## Data model

Changes made by spec 02 (one migration). Intent level; spec 02 picks exact Prisma syntax.

**Assignment** (existing, extended)
- `prepareStatus` enum: `PREPARING`, `READY`, `FAILED` (null for legacy rows). `prepareStep` enum: `READ_PDF`,
  `BUILD_GUIDE`, `MAKE_AUDIO`, `SCHEDULE`, `PUBLISH`, `DONE`. `prepareAttempts` int, `prepareError` code and
  teacher-facing message, plus a short validation reason for invalid guides when available. Preparation exposes safe
  error details during automatic retries and after terminal failure.
- `interviewFrom`, `interviewTo` (dates), `dailyStartMinute`, `dailyEndMinute` (minutes after local midnight),
  `timezone` (IANA string, default from `VIVA_TIMEZONE`).
- `topicGuide` JSON (contract: `viva/contracts/topicGuide.ts`), `guideVersion` int, `guideModel`, `guidePromptVersion`.
- Existing `assessmentPlan`, plan-review and blueprint fields stay in the schema (legacy rows) but no new code reads them.
- `minDurationMinutes` = 5 and `maxDurationMinutes` = 10 for new assignments (existing column reused for max).

**InterviewAccessGrant** (existing, reused as the slot)
- New `slotStartsAt`. A slot = a grant: `opensAt` = slot − 5 min, `closesAt` = slot + 15 min. `ORIGINAL` grant from the
  scheduler; `RETAKE` grant from "Give new slot".
- Scheduling also enrolls active students who joined after the initial assignment roster was selected. A classroom
  approval runs reconciliation after commit. The worker also checks published Viva assignments with open windows.
  Late enrollment preserves existing grants and uses available starts inside the configured window.

**PreparedAudio** (new)
- `id`, `assignmentId` (nullable: null = global phrase shared by all assignments), `key` (e.g. `greeting`, `ack_1`,
  `topic_opener:<topicId>`), `text`, `textHash`, `voiceId`, `modelId`, `format` (`mp3_44100_64`), `storagePublicId`,
  `bytes`, `durationMs`, `createdAt`. Unique on (`assignmentId`, `key`, `textHash`, `voiceId`).

**InterviewRecording** (spec 121)
- One stored piece of sound: `attemptId`, `speaker`, `messageSequence` (null for a phrase or a repeat without its own
  transcript line), `startMs` (since the interview began, also the play order), `durationMs`, `bytes`, `mimeType`,
  `storagePublicId`, `uploadedAt` (null until the file is stored), `createdAt`. The row is written before the file and
  deleted after it, so no file is ever without a row.

**AssignmentInterviewMessage** (existing, extended)
- `topicId` (string, nullable), `move` (the live move that produced an examiner question, nullable), `liveVerdict`
  (verdict the live judge gave this student answer, nullable), `timing` JSON (per-turn timestamps, see below).
  Legacy `objectiveId`/`conceptId`/`questionTemplateId` stay, unused by new code.

**InterviewEvaluation** (existing, extended)
- `aiScore` decimal(3,1) nullable, `teacherScore` decimal(3,1) nullable, `teacherScoreReason`, `teacherScoredAt`,
  `teacherScoredById`; `needsReview` bool, `reviewReasons` string array, `reviewResolvedAt`, `reviewResolvedById`;
  `scoreStatus` enum `SCORED`, `INCOMPLETE`. `result` JSON now follows `viva/contracts/marking.ts` (`schemaVersion: 4`).

**AssignmentInterviewAttempt**: unchanged columns; `assignmentSnapshot` for new attempts holds the frozen topic guide.

Turn `timing` JSON on the student answer message: `speechEndAt`, `committedAt`, `judgeStartedAt`, `firstTokenAt`,
`firstAudioSentAt`, `audioPlayedAt` (epoch ms), `speculative` (bool, whether the early call was reused),
`fallbackUsed` (bool).

## Topic guide

The judging basis.

Built by spec 08, frozen into each attempt. Per topic: `id`, `name`, `kind` (`core`|`extra`), `source` (`section`
label + `page`), `understandingPoints[]` (`id`, `text`, and from spec 86 the recorded follow-ups `followUp` and `followUpEnglish`), `reasoningChecks[]`, `wrongBeliefs[]` (`id`, `text`,
`wouldPredict`), `probeIdeas[]` (`kind`: `ask_why`|`apply_case`|`predict_outcome`|`counterexample`|`compare`|`step_down`,
`text`), `modelExplanation`, `openingQuestion`. Limits: 3 to 7 topics, at most 5 `core`, 2 to 4 points per topic.
Opening questions must pass the neutral examiner question check. Failed preparation logs validation paths and
messages from generation and repair.

## Scoring rules

Implemented once, in `viva/scoring.ts` (spec 03).

- Point status from marking: `shown_with_reasoning`, `stated_only`, `not_shown`, `contradicted` (+ `correctedLater`). The server alone
  can set a fifth, `not_asked`, for a point the interview never raised because of time or a fault (`marking/unaskedPoints.ts`, spec 92).
  It is left out of the verdict. A topic with only `not_asked` points has no verdict and no weight.
- Topic verdict: **understood** when every point is `shown_with_reasoning` or `stated_only` with at least one
  `shown_with_reasoning`, and nothing `contradicted` unless `correctedLater`; **not understood** when no point is shown
  at all, or any point is `contradicted` and not `correctedLater`; otherwise **partly**.
- Points: understood 1, partly 0.5, not understood 0. Weights: core 2, extra 1.
- Score = 10 × Σ(weight × points) ÷ Σ(weights of all core topics + extra topics that were asked), rounded to the
  nearest 0.5. A core topic never asked counts 0. If the attempt ended with `TECHNICAL_FAILURE`, unasked core topics
  are excluded instead and `scoreStatus` = `INCOMPLETE`.

## HTTP API contract

All under `/api`, JSON, Supabase bearer auth (existing `authMiddleware`); teacher routes check classroom ownership with
the existing authorization helpers. DTO field lists below are the contract for `client/src/lib/vivaTypes.ts` and
`server/src/viva/contracts/dto.ts`. Times are ISO strings; scores are numbers with one decimal.

| Method + path | Spec | Purpose / response |
| --- | --- | --- |
| `POST /classrooms/:classroomId/viva-assignments` | 15 | body: title, interviewFrom, interviewTo, dailyStart "HH:MM", dailyEnd, studentIds or `all`. Returns `AssignmentSummary`. 422 `NOT_ENOUGH_TIME` with `{needed, available}` minutes |
| `POST /viva-assignments/:id/pdf` | 15 | multipart PDF; 422 `PDF_NO_TEXT` for scans; returns `{pages, ok}` |
| `POST /viva-assignments/:id/prepare` | 15 | starts (or retries after FAILED) preparation; 202 `PrepareStatus` |
| `GET /viva-assignments/:id/prepare` | 15 | `PrepareStatus` with classroomId, studentCount, status, step, steps with key, state and detail, and nullable error with code, message and optional reason |
| `GET /teacher/home?classroomId=` | 16 | `TeacherHome`: attention[{kind: missed|review|ready|prepare_failed|marking_failed, assignmentId, count, names[], text}], assignments[`AssignmentSummary`] |
| `GET /teacher/courses` | 102 | `TeacherCourses`: the teacher's own courses with totals, marks and tasks, and interviews per day |
| `GET /teacher/courses/:classroomId` | 102 | `TeacherCourse`: one course and every student's mark per assignment; 404 for another teacher's course |
| `GET /viva-assignments/:id/class` | 16 | `ClassView`: header, topics[{id, name, kind, understood, partly, notUnderstood, commonMistake {text, count} or null}] weakest first, distribution[11], median, belowFive, interviewed, total, avgDurationSec, students[`StudentRow`] |
| `GET /viva-assignments/:id/topics` | 16 | `TopicGuideView`: pdfName, topics (guide without probeIdeas) |
| `GET /viva-attempts/:attemptId/report` | 18, 42 | `StudentReport`: student, attempt meta, aiScore, teacherScore, teacherReason, scoreStatus, summary, needsReview, reviewReasons, topics[{id, name, kind, verdict, finding, steps[], whatsWrong, correctIdea, evidenceLine}] weakest first, transcript[] |
| `GET /viva-attempts/:attemptId/recording` | 124 | `InterviewRecording`: pieces[{id, speaker, sequence, startMs, durationMs}] in order, deletedOn. Empty when nothing was recorded |
| `GET /viva-attempts/:attemptId/recording/:pieceId` | 124 | the sound of one piece (WAV or MP3), `private, no-store` |
| `POST /viva-attempts/:attemptId/score` | 18 | body {score 0..10 step 0.5, reason 3..500}; stores teacher score; AI score kept |
| `POST /viva-attempts/:attemptId/review/resolve` | 18 | marks a flagged report as checked |
| `POST /viva-participants/:participantId/new-slot` | 18 | creates a RETAKE grant at the next free slot; returns `{slotStartsAt, opensAt, closesAt}` |
| `POST /viva-attempts/:attemptId/mark/retry` | 18 | re-queues marking after FAILED (resets retry counters) |
| `GET /student/viva` | 17, 102 | `StudentInterviewCard[]`: assignment (with `classroomId`), slotStartsAt, opensAt, closesAt, state: upcoming|open|in_progress|done|missed, durationSec |
| `POST /student/viva/:assignmentId/join` | 17 | inside the window: reserves the attempt (existing reservation) and returns `{attemptId, ticket}` for the socket; 409 `WINDOW_CLOSED` / `NOT_OPEN_YET` |

`AssignmentSummary`: id, title, classroomId, interviewFrom, interviewTo, topicCount, prepareStatus, done, total,
missed, median (nullable), state: preparing|scheduled|running|finished|failed.
`StudentRow`: participantId, attemptId (nullable), name, roll, slotStartsAt, status: marked|edited|in_interview|scheduled|missed|marking|marking_failed, needsReview, topicVerdicts[] (class-weakest topic order; understood|partly|not|not_asked), score (nullable, effective = teacher ?? AI).

`StudentReport` topic steps follow transcript order. Each step carries `kind`, nullable `question` and `answer`, and
`highlights[{start, end, tone}]` with tone `wrong` or `right`. `questionSequence` and `answerSequence` identify the
corresponding transcript entries, or are null when absent. `wrongStatements[{start, end, why, correctIdea,
exposedByQuestionSequence}]` contains each verified mistake in the answer's text order. Both sets of offsets are
half-open UTF-16 positions in the original answer. An exposing question is referenced by its same-topic question
sequence, or null when unavailable. `broke` marks answered exposing steps. `showsCorrection` marks a later answer
with verified evidence from a point recorded as corrected. Understood topics retain their trail when they contain
verified mistakes or corrections. The new step fields may be absent in older responses, which use the topic-level
`whatsWrong` and `correctIdea` summary fields.

## Live socket protocol

`/ws/interview`: server in spec 22, client in spec 24.

Text frames are JSON `{type, ...}`. Binary frames: client → server = PCM16 mono microphone audio at the sample rate in
`hello`; server → client = MP3 bytes of the audio item most recently announced by `audio.start`.

Client → server: `hello {attemptId, ticket, sampleRate}` · (binary audio, sent all the time from the student's turn until the
examiner's first sound) · `control.repeat` · `control.need_time` · `audio.started {audioId, speechToOnsetMs?}` · `audio.played {audioId}` · `leave` · `ping`.
Server → client: `ready {resumed, elapsedSec, topicIndex, topicCount, closingNotice?}` · `topic.progress {topicIndex}` · `state {value: examiner|listening|thinking|reconnecting|closing|ended}` ·
`question {id, text, final}` (text may arrive in growing chunks with `final:false`) · `caption {text, final}` (student
words, partial then final) · `audio.start {audioId, kind: ack|prepared|stream}` · (binary) · `audio.end {audioId}` ·
`ended {reason: completed|left|time|failed}` · `error {code, message, retryable}`.

See [Live turn intents](#live-turn-intents) for the repeat and think-time controls and the optional state caption action.

The server never sends correctness to the client. On join and resume, `ready` supplies the one-based `topicIndex`
and `topicCount` for "Topic 3 of 5". On the same connection, `topic.progress` supplies the new one-based index
immediately before the new topic's opening `question` frame. Same-topic follow-ups send no progress frame.
The client accepts progress indices from 1 through the `topicCount` established by `ready`.

On join and resume, `ready.closingNotice {startSec, softCloseSec}` gives the one-minute cue window in seconds
since the attempt started. The server derives both values from the guide's interview budget. The client shows
the visual cue during active conversation from `startSec` inclusive to `softCloseSec` exclusive, while the spoken
notice waits for an eligible turn boundary. Older payloads without usable timing show the cue from 660 to
719 seconds.

`audio.started` reports browser playback onset independently of `audio.played`, which acknowledges completion.
The answer's timing JSON stores the first reported onset as `firstPlayback`, including its acknowledgement, and
the first onset among its other examiner audio as `responsePlayback`. Each onset records `kind`, `receivedAt`
(server epoch ms), and optional `speechToOnsetMs` (elapsed on the browser's monotonic clock).

## Live turn intents

The judge header in `server/src/viva/contracts/liveTurn.ts` accepts an optional `intent` and defaults it to
`answer` when absent. The verdict and move use the existing contract. The session first checks the final
transcript with `matchTurnIntent`. A match can use the actions below directly. A `null` match leaves intent
classification to the one live model call. Only `answer` is judged for understanding or counts toward the
per-topic question cap. The interview clock continues for every turn.

| Student intent | Examiner action (spec 45 §2) |
| --- | --- |
| `answer` | Judge understanding and use the existing live moves. |
| `dont_know` | First on a topic, `easier` gives a short reassurance and asks one prepared, concrete question on the same topic. Second on the topic, `reassure_next` gives a kind spoken transition and opens the next topic. Mark the topic as not shown when moving on. |
| `skip_request` | `reassure_next` gives a kind spoken transition and opens the next topic. Mark the topic as not shown. |
| `repeat_request` | `repeat` plays a prepared preface and replays the current question verbatim using its existing audio. |
| `clarify_request` | `rephrase` asks the same question in simpler words without hints. After one rephrase per question, handle another request as `dont_know`. |
| `think_time` | `grant_time` gives a short acknowledgement and one extended, 30-second silence window. |
| `asks_examiner` | `decline_and_reask` politely declines to give the answer or feedback and re-asks. For a process question, `process_reply` gives a short fixed factual reply and re-asks. |
| `unclear` | `ask_again` asks the student to say it again. Two unclear turns in a row lead to `reassure_next`. |

Client → server frames `{"type":"control.repeat"}` and `{"type":"control.need_time"}` carry no additional
fields. While listening, handle them like `repeat_request` and `think_time`, respectively.

Server → client `state {value, action?}` may include one of the named examiner actions above for a neutral
caption. An omitted action clears the active caption action. Student transcript `caption {text, final}`
frames keep their existing shape. The policy, socket wiring, and caption UI are implemented by specs 50 and 53–55.

### Lost connections (specs 130–141)

- Limits: 300 offline seconds and 3 returns for one interview; a drop under 30 seconds uses no return. One server file
  holds them: `viva/live/offlineTime.ts`.
- `ping` may carry an `id`. The server answers only those, with `pong` and the same `id`.
- `ready` gets `offline: {returnWithinSec, returnsLeft}`: what is left if the connection drops now. Old tabs ignore it. The
  browser sends a `ping` only after it got this.
- There is no limit for one network, only 200 live connections for the whole server.
- A connection that closes while the examiner says goodbye finishes the interview normally.
- A disconnection starts at the last sign of the student. `resumeUntil` is the moment the limit is used up.
- `finishBy` is the start plus 12 minutes plus the 5 offline minutes and never changes. The session itself ends the
  interview after 12 minutes of connected time.
- An interview nobody returned to ends as `COMPLETED` with `failureCode` `CONNECTION_LOST`.

### How the examiner talks (specs 142–156)

- Not understanding a question gives the same question in easier words, then with an example, then in small parts. Never an
  easier idea. It changes no mark point.
- New modules in `server/src/viva/live/`: `oneQuestion.ts` (144), `variety.ts` (145), `simplify.ts` (147),
  `intentMeaning.ts` (146). Only `simplify.ts` calls a model.
- Whether a student understood is decided by the model, by meaning and in any language. Never add a rule that depends on a
  list of phrases: `turnIntent.ts` is only a shortcut for the most common ones.
- A student's variety follows from a seed, so a reconnect gives the same questions. All students are marked on the same points.
- The plan of an interview can grow once, to 15 minutes, while core points are open. `finishBy` becomes the start plus 15
  minutes plus the 5 offline minutes.
- `ready.speechRate` and `topic.progress.closingNotice` are optional. Never add a new message type for old tabs.
- `VIVA_SPEECH_RATE`: 0.8 to 1, default 0.9, applied in the browser.

## Conversational live engine

Decided in [spec 83](./83-conversational-interview-decisions.md), built by specs 84–98. There is no button to end an answer.

| Module in `server/src/viva/` | Owns | Must never |
| --- | --- | --- |
| `contracts/coverage.ts` (85) | Point statuses, reply parts, stored question and answer details | Hold logic |
| `live/endpoint.ts` (88) | When an answer has ended | Use loudness alone, or do I/O |
| `live/transcriptSession.ts` (89) | One transcription connection per interview | Decide that an answer ended |
| `live/coverage.ts` (90) | What the student has shown per point, and the next target | Know about time or audio |
| `live/interviewBudget.ts`, `live/policy.ts` (93) | Topic order, question and time limits, return visits | Treat a technical failure as an answer |
| `live/examinerPrompt.ts` (91), `live/examinerTurn.ts` (94) | One streamed reply: decision, spoken line, point updates | Choose the topic |
| `live/wording.ts`, `live/hints.ts` (91) | Whether a line may be spoken: neutral, no hint, right language | Call a model |
| `live/preparedQuestions.ts` (96) | Choosing a recorded question that was not asked yet | Choose the topic |
| `live/session.ts` (95, 96) | Connecting the parts and playing audio | Contain a second silence rule or topic rule |

One turn: partials → `endpoint` sees the answer looks finished → the reply starts early → answer ends → reply confirmed → spoken
line streams to the voice → point updates change coverage → the policy picks the next target. New words before the examiner's
first sound cancel the reply and join the same answer.

When a reply fails: prepared follow-up for the target point, then the easier question, then repeat the question. Only the policy
ends a topic. A point gets at most 2 questions in the first visit and 1 more on a return visit. A visit that has no new question left ends instead of repeating one. A topic's first question is drawn per student from `openingQuestion` and `otherOpeners` (`live/preparedQuestions.ts`, seeded with the attempt ID). In the student's pause the session already asks the model and connects the voice (`voice.prepareSpeech`); nothing is played until the answer is over, and both are dropped if the student goes on. `lib/openai.ts` keeps connections open for 2 minutes, so a reply does not wait for a new one.

`scripts/conversationEval.ts` (98) runs eight scripted students through the real session and checks the result.

Stored details use the existing `timing` JSON column on `AssignmentInterviewMessage`; every new field is optional.

## Configuration

Read through each module's `deps`/defaults; spec 23 adds every one to `config/env.ts` validation and `.env.example`.

| Var | Default | Used by |
| --- | --- | --- |
| `VIVA_TIMEZONE` | `Asia/Karachi` | 09, 15 |
| `VIVA_GUIDE_MODEL` | `OPENAI_INTERVIEW_MODEL` | 08 |
| `VIVA_LIVE_MODEL` | `OPENAI_FAST_INTERVIEW_MODEL`, else `gpt-6-luna` | 94, 98 |
| `VIVA_MARKING_MODEL` | `OPENAI_EVALUATION_MODEL` | 12 |
| `VIVA_WAIT_FINISHED_MS`, `_UNSURE_MS`, `_UNFINISHED_MS`, `_MAX_MS` | `600`, `1200`, `2500`, `4000` | 88 |
| `VIVA_REPLY_SLOW_MS`, `VIVA_REPLY_TIMEOUT_MS` | `1500`, `4000` | 94 |
| `ELEVENLABS_STT_MODEL` | `scribe_v3_live` | 89 |
| `ELEVENLABS_STT_API_KEY` | `ELEVENLABS_API_KEY`; a key only for listening | – |
| `VIVA_LISTENING_PROVIDER` | `VIVA_SPEECH_PROVIDER`; who turns the student's speech into text | – |
| `VIVA_VOICE_PROVIDER` | `VIVA_SPEECH_PROVIDER`; who speaks for the examiner | – |
| `VIVA_SPEECH_PROVIDER` | `elevenlabs` (or `assemblyai`, with `ASSEMBLYAI_API_KEY`); for whichever of the two above is not set | – |
| `ASSEMBLYAI_STT_MODEL`, `ASSEMBLYAI_TTS_MODEL` | `assemblyai-stt-3-7-realtime-agent`, `assemblyai-tts-1-1` | – |
| `VIVA_WORKER_PREPARES` | `true`; `false` on a second worker that shares the database | – |
| `VIVA_RECORD_AUDIO` | `false`; needs the `InterviewRecording` table | 121 |
| `VIVA_RECORDING_DAYS` | `90` (1 to 365); the worker deletes older sound | 121 |
| `ELEVENLABS_STT_LANGUAGE` | `ur` (with English), or `en`, `auto` | 89 |
| `ELEVENLABS_TTS_MODEL` | `eleven_flash_v2_5` for `VIVA_EXAMINER_LANGUAGE=english`, `eleven_v3_conversational` for `urdu_mix` | 06 |
| `ELEVENLABS_VOICE_ID` | none (required for TTS) | 06 |

## Background jobs

pg-boss (existing). Queue names and payload schemas live in `viva/queues.ts` (spec 03): `viva.prepare-assignment`
`{assignmentId}`, `viva.mark-attempt` `{attemptId, generation}`. Enqueue through the existing outbox pattern for
marking (transaction-safe); preparation is enqueued directly after the HTTP request commits. Handlers are idempotent
and resume from the persisted step.

Preparation has a 480-second active job limit and a 60-second heartbeat. pg-boss retries stopped deliveries from
their saved step. The worker marks stale preparations with no remaining queued or active delivery as failed so the
teacher can retry them.

## Test data strategy

- Unit tests: in-memory fakes passed through `deps`. Fixture builders for a topic guide, a transcript and a marking
  result live in `server/tests/vivaFixtures.ts` (spec 03) and are reused by every server viva test.
- E2E (spec 33): the client is driven against **mocked HTTP routes and a mocked WebSocket** with Playwright
  (`page.route`, `page.routeWebSocket`), extending the existing pattern in `client/e2e/fixtures/workspace.ts`. No real
  AI or speech provider is called in e2e.

## Error and edge-case boundaries

- Preparation failure never loses the upload: status `FAILED` with a retry button; steps resume.
- Live path: model timeout or bad output → prepared follow-up (spec 96); lost transcription → reconnect with the current
  answer, then stop with an error (no paid fallback, by the owner's choice); TTS failure → the prepared question.
- Disconnect: 5 minutes offline in total and 3 returns, with the clock stopped. After that the attempt ends, is marked as
  incomplete on what was asked, and is flagged for the teacher.
- Recording failure: three tries, then that piece is left out and logged. The interview never waits for storage.
- Marking failure: 3 tries with backoff, then `FAILED` visible to the teacher with retry; transcript always available.

## Invariants

Violating one is a defect.

1. No LLM output reaches the database or a client without passing its Zod contract in `viva/contracts/`.
2. Every quote shown to a teacher was verified word-for-word against the stored transcript by `viva/quotes.ts`.
3. The score is computed only by `viva/scoring.ts`; no prompt asks a model for the final score.
4. The AI score is never overwritten; a teacher score is stored beside it with a reason.
5. The live path makes at most one LLM call per student answer, streamed, cancellable, with a timeout; follow-up text
   is streamed into TTS before the call finishes.
6. Fixed phrases and topic opening questions are never synthesised during an interview; they come from `PreparedAudio`.
7. A live turn does not reload the full message history from the database; session state is held in memory and
   persisted incrementally (one write per message).
8. The examiner never tells the student whether an answer is right and never explains the answer.
9. New `viva` modules receive the database, AI clients, storage and clock through `deps`.
10. Every endpoint in the API table is called by at least one client spec; every client call targets a listed endpoint.
11. No raw hex or raw palette class in client code; only `DESIGN-SYSTEM.md` tokens.
12. The legacy CV flow is untouched.
13. Loudness alone never keeps an answer open or cancels a finished one; only new words do.
14. A technical failure never changes the topic by itself, and its code is always stored with the turn.
15. A point the interview never asked about because of time or a fault never lowers the score.
