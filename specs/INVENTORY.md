# Inventory — what already exists

**Check this before creating any component, hook, constant, type, or util.** If a near match exists, extend it.

Record additions in `specs/inventory/NN-<slug>.md` using the entry shape below. Spec 34 consolidated
specs 01–33 here. Where an older entry names a screen or part that round 5 replaced, the entry of specs 101–118 at the end is the valid one. See [the verification inventory](inventory/34-verification-pass.md) for the handoff.

Entry shape:

```markdown
### `<anchor-name>`
`<path>` — <one-line purpose>
**Use instead of:** <what not to build>
**Added by:** spec NN (or "existing").
```

## API / services (server, existing, reused by the redesign)

### `auth-middleware`
`server/src/middlewares/auth.middleware.ts` — Supabase bearer auth, sets the user on the request.
**Use instead of:** any new auth check. **Added by:** existing.

### `authorization`
`server/src/middlewares/authorization.middleware.ts` — role / classroom ownership checks.
**Use instead of:** ad-hoc teacher-owns-classroom queries. **Added by:** existing.

### `rate-limit`
`server/src/middlewares/operational.middleware.ts` — `userRateLimit({ name, limit, windowMs })`, request context.
**Use instead of:** a new limiter. **Added by:** existing.

### `pdf-upload`
`server/src/controllers/assignment.controller.ts` — the existing `assignmentPdfMiddleware` reused by the Viva upload route.
**Use instead of:** new multipart handling. **Added by:** existing.

### `pdf-text`
`server/src/utils/resume.utils.ts` — `PDFParse`-based text extraction used by the assignment PDF upload path.
**Use instead of:** a second PDF parser. **Added by:** existing.

### `private-storage`
`server/src/services/cloudinary.service.ts` — `uploadPrivateRawAsset`, `createPrivateDownloadUrl`, `deletePrivateRawAsset`.
**Use instead of:** direct Cloudinary SDK calls (PDFs and prepared audio both go through it). **Added by:** existing.

### `attempt-reservation`
`server/src/services/attemptReservation.service.ts` — `reserveAssignmentAttempt(assignmentId, studentId, now)`, `AttemptPolicyError`.
**Use instead of:** creating attempts by hand. **Added by:** existing.

### `attempt-activation`
See [Viva socket services](#viva-socket-services) for ticket activation, leases, and snapshot freezing.

### `interview-ticket`
`server/src/services/interviewTicket.service.ts` — `issueInterviewTicket`, `consumeInterviewTicket` (single-use, hashed).
**Use instead of:** a new socket token. **Added by:** existing.

### `evaluation-outbox`
See [Viva attempt completion](#viva-complete-attempt) for the transactional marking outbox write.

### `outbox-dispatch`
`server/src/jobs/outboxDispatcher.ts` — moves outbox rows into pg-boss. **Use instead of:** a second dispatcher. **Added by:** existing.

### `realtime-stt`
`server/src/services/elevenLabsRealtimeStt.service.ts` — ElevenLabs realtime STT stream (partials, commit). **Use instead of:** a new STT client. **Added by:** existing (upgraded by spec 05).

### `batch-stt`
`server/src/services/stt.service.ts` — OpenAI batch transcription fallback. **Use instead of:** another fallback. **Added by:** existing.

### `wav`
`server/src/utils/wav.ts` — PCM16 → WAV for the fallback. **Added by:** existing.

### `openai-client` / `prisma-client`
`server/src/lib/openai.ts`, `server/src/lib/prisma.ts` — the singletons that production wiring passes into `deps`.
**Added by:** existing.

## Components (client, existing)

### `product-components`
`client/src/components/product/` — `EmptyState`, `PageHeader`, `PageSkeleton`, `StatusLabel`, kept only for the protected old
`Dashboard.tsx`. Use the parts under [spec 104](#104-charts-and-shared-parts) instead.

### `app-shell`
See [Viva AppShell](#viva-app-shell) for the authenticated layout.

### `route-guards`
`client/src/routes/ProtectedRoute.tsx`, `RoleRoute.tsx` — auth and role gates. **Use instead of:** new guards.

## Hooks (client, existing)

### `assignment-voice`
See [Viva voice hook](#viva-voice-hook) for mic capture, MP3 playback, and the socket.
The hook reuses `client/public/mic-processor.js` for AudioWorklet capture.

### `user`
`client/src/hooks/useUser.ts`, `getUserAccessToken.ts` — current user and bearer token.

## Utils (client, existing)

### `audio-devices`
`client/src/lib/audioDevices.ts` — device listing / permission helpers (setup check reuses it).

### `classroom-time`
`client/src/lib/classroomTime.ts` — date/time formatting for classroom times.

### `turn-gate`
`client/src/lib/interviewTurnGate.ts` — speech start gating from mic levels.

## Constants

### `api-base-url`
`client/src/const/url.ts` — API and socket base URLs.

## Types

See [Viva contracts](#03-viva-contracts-scoring-and-quote-checks) and [client DTO types](#viva-client-dtos).

## Test helpers and fixtures

### `e2e-workspace-fixture`
See [Viva e2e workspace](#viva-e2e-workspace) for the Playwright API mock pattern.

## 01 Live latency spike

### `latency-spike`
`server/scripts/latencySpike.ts` — Manual benchmark for Scribe v3 Live turn detection, streamed OpenAI judging, and Flash v2.5 first audio byte.
**Use instead of:** a separate benchmark for the same live-turn stages.
**Added by:** spec 01.

### `latency-timing-helpers`
`server/scripts/latencySpike.ts` — `percentile` interpolates a sample distribution and `stageDeltas` computes signed elapsed times from optional timestamps.
**Use instead of:** duplicating the spike's percentile or stage-delta arithmetic.
**Added by:** spec 01.

## 02 Viva data model and migration

### `viva-assignment-fields`
`server/prisma/schema.prisma` — `Assignment` gains `prepareStatus` (`AssignmentPrepareStatus`), `prepareStep` (`AssignmentPrepareStep`), `prepareAttempts`, `prepareError`, `interviewFrom`, `interviewTo`, `dailyStartMinute`, `dailyEndMinute`, `timezone`, `minDurationMinutes`, `topicGuide`, `guideVersion`, `guideModel`, `guidePromptVersion`, and the `preparedAudio` relation. Viva creation also sets the existing `maxDurationMinutes` field.
**Use instead of:** separate storage for prepare progress, interview schedules, or topic guides.
**Added by:** spec 02.

### `viva-slot-field`
`server/prisma/schema.prisma` — `InterviewAccessGrant.slotStartsAt` is the nullable, indexed start time for original and retake slots.
**Use instead of:** a separate slot table.
**Added by:** spec 02.

### `prepared-audio-model`
`server/prisma/schema.prisma` — `PreparedAudio` stores `id`, `assignmentId`, `assignment`, `key`, `text`, `textHash`, `voiceId`, `modelId`, `format`, `storagePublicId`, `bytes`, `durationMs`, and `createdAt`. A null `assignmentId` identifies a global phrase. The migration enforces uniqueness for both assignment clips and global phrases.
**Use instead of:** per-assignment copies of global phrases or a second audio metadata store.
**Added by:** spec 02.

### `viva-message-fields`
`server/prisma/schema.prisma` — `AssignmentInterviewMessage` stores `topicId`, `move`, `liveVerdict`, and `timing`, with an index on `(attemptId, topicId)`.
**Use instead of:** a second transcript or turn timing table.
**Added by:** spec 02.

### `viva-evaluation-fields`
`server/prisma/schema.prisma` — `InterviewEvaluation` stores `aiScore`, `teacherScore`, `teacherScoreReason`, `teacherScoredAt`, `teacherScoredById`, `needsReview`, `reviewReasons`, `reviewResolvedAt`, `reviewResolvedById`, and `scoreStatus` (`EvaluationScoreStatus`). The existing `result` field holds marking results.
**Use instead of:** a separate score or review table.
**Added by:** spec 02.

### `viva-schema-migration`
`server/prisma/migrations/20261210000000_viva_redesign/migration.sql` — Additive migration for the Viva schema, including a partial unique index for global phrases.
**Use instead of:** repeating these schema changes in downstream specs.
**Added by:** spec 02.

### `viva-schema-test`
`server/tests/vivaSchema.test.ts` — Checks the three generated enum exports and the generated Prisma inputs for the new fields.
**Use instead of:** opening a database connection to verify generated enums and write types.
**Added by:** spec 02.

## 03 Viva contracts, scoring and quote checks

### `viva-topic-guide-contract`
`server/src/viva/contracts/topicGuide.ts` — `topicSchema`, `topicGuideSchema`, `Topic`, and `TopicGuide` define the frozen judging basis and validate the guide's limits and IDs.
**Use instead of:** separate schemas for generated guides, persisted guides, and attempt snapshots.
**Added by:** spec 03.

### `viva-live-turn-contract`
`server/src/viva/contracts/liveTurn.ts` — `liveVerdictSchema`, `liveMoveSchema`, `liveHeaderSchema`, `liveQuestionSchema`, `LiveVerdict`, `LiveMove`, `LiveHeader`, `LiveQuestion`, `MAX_LIVE_QUESTION_CHARS`, and `LIVE_MOVE_LABELS` define the streamed judge output and report labels.
**Use instead of:** independent definitions of live verdicts, moves, question limits, or labels.
**Added by:** spec 03.

### `viva-marking-contract`
`server/src/viva/contracts/marking.ts` — `pointStatusSchema`, `evidenceQuoteSchema`, `markedPointSchema`, `wrongStatementSchema`, `markedTopicSchema`, `markingResultSchema`, `PointStatus`, `EvidenceQuote`, `MarkedPoint`, `WrongStatement`, `MarkedTopic`, and `MarkingResult` define version 4 marking evidence.
**Use instead of:** separate provider-output and persistence shapes for marking evidence.
**Added by:** spec 03.

### `viva-assignment-dtos`
`server/src/viva/contracts/dto.ts` — `createAssignmentBodySchema` / `CreateAssignmentBody`, `notEnoughTimeDetailsSchema` / `NotEnoughTimeDetails`, `pdfUploadResponseSchema` / `PdfUploadResponse`, `assignmentSummarySchema` / `AssignmentSummary`, and `prepareStatusSchema` / `PrepareStatus` cover assignment creation, PDF upload, and preparation.
**Use instead of:** inline assignment request validation or preparation response types.
**Added by:** spec 03.

### `viva-teacher-read-dtos`
`server/src/viva/contracts/dto.ts` — `teacherHomeQuerySchema` / `TeacherHomeQuery`, `teacherHomeSchema` / `TeacherHome`, `studentRowSchema` / `StudentRow`, `classViewSchema` / `ClassView`, and `topicGuideViewSchema` / `TopicGuideView` cover teacher home, class results, and the teacher-facing guide projection.
**Use instead of:** per-controller DTO types for teacher views.
**Added by:** spec 03.

### `viva-report-dtos`
`server/src/viva/contracts/dto.ts` — `studentReportSchema` / `StudentReport`, `setScoreBodySchema` / `SetScoreBody`, and `newSlotResponseSchema` / `NewSlotResponse` cover reports, overrides, and the retake slot response.
**Use instead of:** inline report or score override validation.
**Added by:** spec 03.

### `viva-student-dtos`
`server/src/viva/contracts/dto.ts` — `studentInterviewCardSchema` / `StudentInterviewCard`, `studentInterviewsSchema` / `StudentInterviews`, and `joinInterviewResponseSchema` / `JoinInterviewResponse` cover the student list and one-use join ticket.
**Use instead of:** student responses that reuse teacher report DTOs.
**Added by:** spec 03.

### `viva-scoring`
`server/src/viva/scoring.ts` — `topicVerdict`, `scoreAttempt`, `TopicVerdict`, `ScoreAttemptInput`, and `AttemptScore` compute guide-ordered verdicts, weighted half-point scores, and completion status.
**Use instead of:** model-supplied scores or separate scoring formulas in jobs, reports, and aggregates.
**Added by:** spec 03.

### `viva-quotes`
`server/src/viva/quotes.ts` — `verifyQuote`, `highlightSpans`, `TranscriptMessage`, `QuoteOffsets`, `QuoteMatch`, `HighlightQuote`, and `HighlightSpan` match complete tokens and return half-open UTF-16 offsets into the original answer.
**Use instead of:** fuzzy quote matching or finding report offsets in rewritten text.
**Added by:** spec 03.

### `viva-queues`
`server/src/viva/queues.ts` — `VIVA_PREPARE_QUEUE`, `VIVA_MARK_QUEUE`, `VIVA_MARK_EVENT`, `prepareAssignmentPayloadSchema`, `markAttemptPayloadSchema`, `PrepareAssignmentPayload`, and `MarkAttemptPayload` define job names, the marking outbox event, and queue payloads.
**Use instead of:** hardcoded names or new outbox infrastructure.
**Added by:** spec 03.

### `viva-fixtures`
`server/tests/vivaFixtures.ts` — `buildTopicGuide`, `buildTranscript`, `buildMarkingResult`, and `FixtureMessage` create a five-topic hash-table guide and a matching transcript and marking record.
**Use instead of:** separate guide and evidence examples in downstream unit tests.
**Added by:** spec 03.

### `viva-contracts-and-scoring-tests`
`server/tests/vivaContracts.test.ts`, `server/tests/vivaScoring.test.ts`, and `server/tests/vivaQuotes.test.ts` — Exercise schema limits, score computation and transcript offsets with the Node unit runner.
**Use instead of:** testing these pure rules through a provider call or database.
**Added by:** spec 03.

## 04 Client design tokens and fonts

### `viva-color-tokens`
`client/src/index.css` — Defines `--{canvas,sidebar,surface,surface-2,hover,line,line-strong,ink,ink-hover,ink-2,ink-3,ink-4,blue,blue-hover,blue-soft,blue-tint,red,red-soft,red-tint}` and corresponding `--color-*` theme variables for utilities such as `bg-surface-2`, `text-ink-3`, and `border-line`.
**Use instead of:** raw colors and palette utilities.
**Added by:** spec 04.

### `viva-typography-tokens`
`client/src/index.css`, `client/package.json` — Self-hosts Hanken Grotesk through `@fontsource-variable/hanken-grotesk` and Noto Naskh Arabic (400, 500) through `@fontsource/noto-naskh-arabic`, both locked at 5.3.1. Provides `--font-sans` and `--font-urdu` (`font-sans`, `font-urdu`), `--text-{xs,sm,base,md,lg,xl,2xl,report-score,live-question,live-question-sm}` (`text-*`), `--leading-{body,title}` (`leading-body`, `leading-title`), `--tracking-title` (`tracking-title`) and `--container-copy` (`max-w-copy`). Urdu runs with `lang="ur" dir="rtl"` inherit Naskh.
**Use instead of:** separate font loads or inline sizes. Pair `text-live-question` with `max-[680px]:text-live-question-sm` for narrow screens.
**Added by:** spec 04.

### `viva-spacing-and-elevation`
`client/src/index.css` — Provides `--spacing-s1` to `--spacing-s8` (for example `gap-s3` or `p-s5`), `--radius-{sm,md,lg}` (`rounded-sm`, `rounded-md`, `rounded-lg`), `--shadow` and `--shadow-lg` (`shadow`, `shadow-lg`).
**Use instead of:** custom spacing, corner sizes or elevation.
**Added by:** spec 04.

### `viva-motion-and-focus`
`client/src/index.css` — Provides `--ease-out`, `--ease-in-out` (`ease-out`, `ease-in-out`), and `--duration-{button-press,button-hover,bar-grow,histogram-grow,bar-stagger,orb-bar-short,orb-bar,orb-bar-long,orb-ring,orb-thinking,answer-focus,question-enter,inline-reveal,spinner,reduced-motion}`. Use CSS variable utilities such as `duration-(--duration-button-hover)` and `delay-(--duration-bar-stagger)`, or reference the variables in keyframes and animation shorthands. Also provides `--scale-button-press`, `--scale-orb-bar-{min,max}`, `--opacity-orb-thinking`, and `--reveal-offset` for variable-backed scale, opacity, and translate utilities. Includes global keyboard focus and reduced-motion styles.
**Use instead of:** repeated timings, easing curves, focus rings and reduced-motion media queries.
**Added by:** spec 04.

### `viva-token-names`
`client/src/lib/designTokens.ts`, `client/tests/designTokens.test.ts` — Exports `colorTokens` / `ColorToken` and `verdictKinds` / `VerdictKind`. The unit tests compare the closed color list and CSS declarations with the approved color table.
**Use instead of:** per-component lists of color and verdict names.
**Added by:** spec 04.

### `viva-legacy-token-aliases`
`client/src/index.css` — Maps the workspace's remaining `--ui-*` variables to Viva tokens. Spec 32 removed the unused focus and sans aliases. Keeps the legacy `--color-{paper,secondary,accent,rule}` and `--font-serif` Tailwind aliases. The spec 04 Log lists each mapping.
**Use instead of:** maintaining a separate palette for existing workspace styles.
**Added by:** spec 04.

## 05 STT semantic turn detection

**Replaced by spec 89.** The one-answer connection described here was removed; use `continuous-stt`.

### `realtime-stt-turn-detection`
`server/src/services/elevenLabsRealtimeStt.service.ts` — `openElevenLabsRealtimeStt` streams one answer. `onPartial(text, turnProbability)` receives a number from 0 to 1 or `null`. `onTurnCommitted(text)` receives automatic commits, which also reach the existing `onCommitted(result)` callback. Manual commits resolve `commit()` with the raw transcript in both result fields.
**Use instead of:** a new STT client or polling for provider commits.
**Added by:** spec 05.

### `realtime-stt-configuration`
`server/src/services/elevenLabsRealtimeStt.service.ts` — Reads `ELEVENLABS_STT_MODEL` (default `scribe_v3_live`), `ELEVENLABS_COMMIT_STRATEGY` (default `turn_prediction`, accepts `vad`), and `ELEVENLABS_VAD_SILENCE_SECONDS` (default 0.8, range 0.3–3.0). A strategy rejection during setup triggers one retry with VAD. `ELEVENLABS_ROMAN_URDU_TRANSCRIPTS` has no effect on the realtime stream.
**Use instead of:** configuring segmentation or transcript edits in socket handlers.
**Added by:** spec 05.

### `realtime-stt-tests`
`server/tests/elevenLabsRealtimeStt.test.ts` — Verifies the realtime connection, callbacks, manual commits, VAD retry and failures against an in-process WebSocket server.
**Use instead of:** calling the live provider for unit tests.
**Added by:** spec 05.

## 06 TTS provider (ElevenLabs Flash v2.5)

### `viva-tts-provider`
`server/src/viva/audio/ttsProvider.ts` — `createTtsProvider`, `TtsProvider`, and `TtsProviderDeps` define the injectable ElevenLabs Flash v2.5 provider. `synthesize(text, {signal})` returns MP3 bytes, format `mp3_44100_64`, and `durationMs: null` because the HTTP response has no duration metadata.
**Use instead of:** direct ElevenLabs HTTP calls from prepared-audio jobs.
**Added by:** spec 06.

### `viva-tts-stream`
`server/src/viva/audio/ttsProvider.ts` — `openStream({signal})` returns a `TtsStream` with `pushText`, `finish`, `onAudio`, `onDone`, `onError`, and `cancel`. Send chunks that end at word boundaries. The provider adds the required trailing space to each text frame and flushes the first nonempty chunk.
**Use instead of:** buffering the full follow-up or managing an ElevenLabs socket in voice output.
**Added by:** spec 06.

### `viva-tts-errors`
`server/src/viva/audio/ttsProvider.ts` — `TtsError` and `TtsErrorCode` cover missing configuration (`TTS_NOT_CONFIGURED`), blank synthesis input (`TTS_INVALID_TEXT`), transport and provider failures (`TTS_PROVIDER_ERROR`), and the 2-second first-audio deadline (`TTS_TIMEOUT`).
**Use instead of:** parsing provider response text to classify TTS failures.
**Added by:** spec 06.

### `viva-tts-default`
`server/src/viva/audio/ttsProvider.default.ts` — `ttsProvider` reads the ElevenLabs API key, voice ID, and optional model override on first use.
**Use instead of:** duplicating provider setup in jobs or live sessions.
**Added by:** spec 06.

### `viva-tts-tests`
`server/tests/vivaTtsProvider.test.ts` — Verifies HTTP synthesis and the stream lifecycle with a fake fetch and WebSocket.
**Use instead of:** calling ElevenLabs from unit tests.
**Added by:** spec 06.

## 07 Client API layer and DTO types

### `viva-client-dtos`
`client/src/lib/vivaTypes.ts` — Exports `CreateAssignmentBody`, `CreateAssignmentForm`, `NotEnoughTimeDetails`, `PdfUploadResponse`, `AssignmentSummary`, `PrepareStatus`, `PrepareState`, `PrepareStep`, `TeacherHomeQuery`, `TeacherHome`, `ClassView`, `StudentRow`, `TopicKind`, `TopicVerdict`, `TopicGuideView`, `StudentReport`, `SetScoreBody`, `NewSlotResponse`, `StudentInterviewCard`, `StudentInterviews`, `JoinInterviewResponse` and `ApiError`.
**Use instead of:** per-screen copies of Viva DTOs or status unions.
**Added by:** spec 07.

### `viva-client-assignment-api`
`client/src/api/viva.api.ts` — `createAssignment(classroomId, body)`, `uploadPdf(assignmentId, file, {onProgress, signal})`, `startPrepare(assignmentId)` and `getPrepareStatus(assignmentId)` handle create, PDF upload with percent progress, preparation retry and polling.
**Use instead of:** assembling assignment HTTP calls in a page.
**Added by:** spec 07.

### `viva-client-teacher-api`
`client/src/api/viva.api.ts` — `getTeacherHome`, `getClassView`, `getTopics`, `getReport`, `setScore`, `resolveReview`, `newSlot` and `retryMarking` handle teacher views and actions.
**Use instead of:** assembling teacher results HTTP calls in a page.
**Added by:** spec 07.

### `viva-client-student-api`
`client/src/api/viva.api.ts` — `getStudentInterviews()` returns the student's cards and `joinInterview(assignmentId)` reserves an attempt and returns its socket ticket.
**Use instead of:** assembling student interview HTTP calls in a page or hook.
**Added by:** spec 07.

### `viva-client-api-helpers`
`client/src/api/viva.api.ts` re-exports `buildCreateAssignmentBody` and `toApiError` from `client/src/lib/vivaTypes.ts`. The helpers construct a typed create payload and preserve server error codes, messages and details.
**Use instead of:** formatting the create request or unpacking Axios errors in a page.
**Added by:** spec 07.

### `viva-query-keys`
`client/src/lib/vivaQueryKeys.ts` — `vivaKeys` exports the `all` prefix and the `prepare`, `home`, `class`, `topics`, `report`, `studentInterviews`, `createAssignment`, `uploadPdf`, `startPrepare`, `setScore`, `resolveReview`, `newSlot`, `retryMarking` and `join` factories.
**Use instead of:** inline React Query cache, invalidation or mutation keys.
**Added by:** spec 07.

### `viva-client-api-tests`
`client/tests/vivaApi.test.ts` — Checks assignment defaults and explicit form values, Axios capacity errors and network failures with the Node unit runner.
**Use instead of:** calling a live server to exercise request-body and error normalization.
**Added by:** spec 07.

## 08 Topic guide generator

### `viva-pdf-sections`
`server/src/viva/guide/pdfSections.ts` — `splitPdfSections`, `PdfSection`, and `PdfSections` turn per-page or joined PDF text into labeled, page-numbered sections and report whether the 60,000-character cap truncated the input. `readPdfSections` calls the shared extractor with a PDF buffer and treats unmarked text as page 1.
**Use instead of:** splitting assignment text or writing another PDF parser in the preparation job.
**Added by:** spec 08.

### `viva-guide-prompt`
`server/src/viva/guide/guidePrompt.ts` — `GUIDE_INSTRUCTIONS` and `GUIDE_PROMPT_VERSION` define the versioned instructions for generating a guide from untrusted assignment text.
**Use instead of:** maintaining a second copy of the preparation prompt.
**Added by:** spec 08.

### `viva-topic-guide-generator`
`server/src/viva/guide/generateTopicGuide.ts` — `generateTopicGuide(deps)(input)`, `TopicGuideDeps`, and `TopicGuideInput` generate and validate a cited guide with at most one repair request. `TopicGuideError` exposes `GUIDE_INVALID` after two invalid outputs.
**Use instead of:** issuing raw guide requests or validating model output in the preparation job.
**Added by:** spec 08.

### `viva-topic-guide-default`
`server/src/viva/guide/generateTopicGuide.default.ts` — `generateTopicGuide(input)` uses the shared OpenAI client and resolves `VIVA_GUIDE_MODEL` with the interview model as fallback.
**Use instead of:** configuring an OpenAI client in a guide caller.
**Added by:** spec 08.

### `viva-topic-guide-tests`
`server/tests/vivaPdfSections.test.ts`, `server/tests/vivaTopicGuide.test.ts` — Test PDF section boundaries and truncation, structured requests, citation filtering, validation, and repair without a provider call.
**Use instead of:** calling a live provider to test guide preparation logic.
**Added by:** spec 08.

## 09 Slot scheduler

### `viva-slot-planning`
`server/src/viva/schedule/slots.ts` — `capacity`, `planSlots`, `nextFreeSlot`, `SLOT_MINUTES`, `SlotWindow`, `SlotStudent`, `Slot`, `PlannedSlot`, and `NotEnoughTimeError` expose the timezone-aware timetable, evenly spread original slots, earliest-free retakes, join windows, and capacity shortfalls.
**Use instead of:** counting slots, converting local dates, or calculating grant windows in an API or job.
**Added by:** spec 09.

### `viva-schedule-students`
`server/src/viva/schedule/scheduleStudents.ts` — `scheduleStudents(deps)({ assignmentId })` and `ScheduleStudentsDeps` define the injectable scheduler that creates original grants in one transaction and returns `{ created, skipped }`.
**Use instead of:** planning and writing original grants directly from the preparation job.
**Added by:** spec 09.

### `viva-schedule-students-default`
`server/src/viva/schedule/scheduleStudents.default.ts` — `scheduleStudents({ assignmentId })` wires the shared Prisma client and system clock to the scheduler.
**Use instead of:** configuring database and clock dependencies in production callers.
**Added by:** spec 09.

### `viva-slot-scheduler-tests`
`server/tests/vivaSlots.test.ts`, `server/tests/vivaScheduleStudents.test.ts` — Cover capacity, spread, timezone transitions, retake horizons, join windows, idempotency, capacity failures, and serialization retries.
**Use instead of:** relying on a live database to verify scheduler rules or the transaction retry path.
**Added by:** spec 09.

## 10 Interview policy (pure)

### `viva-interview-state`
`server/src/viva/live/policy.ts` — `initialState`, `applyTurn`, `InterviewState`, `TopicState`, and `AnswerTurn` initialize and reduce the ordered topic state. `applyTurn` records one completed question, the verdict (null on judge failure), the selected outgoing move, and the supplied elapsed seconds.
**Use instead of:** managing question counts and topic clarity in the socket or judge.
**Added by:** spec 10.

### `viva-interview-steps`
`server/src/viva/live/policy.ts` — `nextStep`, `InterviewStep`, `MIN_INTERVIEW_SEC`, `SOFT_CLOSE_SEC`, and `HARD_CLOSE_SEC` select an opener, follow-up, close, or wait until a close deadline. Call `nextStep` at the start and after answers, and use `HARD_CLOSE_SEC` for the mid-answer cutoff.
**Use instead of:** choosing the next topic or duplicating deadlines in the socket.
**Added by:** spec 10.

### `viva-judge-move-policy`
`server/src/viva/live/policy.ts` — `allowedMoves`, `sanitizeJudgeMove`, and `SanitizedJudgeMove` constrain the judge's move before recording an answer. Pass the current question's topic and elapsed seconds when sanitizing an in-flight result. A null header leaves the verdict intact and signals that the pending answer can be recorded with outgoing move `close`. `nextStep` determines when to play the closing. A changed probe needs prepared fallback audio if the judge's text is for the original move.
**Use instead of:** embedding interview constraints in prompts or accepting judge movement verbatim.
**Added by:** spec 10.

### `viva-judge-fallback`
`server/src/viva/live/policy.ts` — `fallbackMove` and `FallbackStep` select the prepared `generic_probe_why` clip, the next eligible opener, or a proposed close. `nextStep` applies the close deadline after recording the turn.
**Use instead of:** making a second judge call or selecting fallback questions in the socket.
**Added by:** spec 10.

### `viva-interview-policy-tests`
`server/tests/vivaPolicy.test.ts` — Exercises the Stage 3 moves, topic order and clarity, question limits, time budgets and cutoffs, and recovery from illegal or missing judge moves.
**Use instead of:** calling a live provider to exercise deterministic policy rules.
**Added by:** spec 10.

## 11 Live judge (streamed, speculative)

**Replaced by specs 91 and 94.** These modules were removed, except `canReuse`; use `viva-examiner-turn` and `viva-examiner-prompt`.

### `viva-judge-prompt`
`server/src/viva/live/judgePrompt.ts` — Exports `buildJudgePrompt`, `JudgeInput`, `JUDGE_PROMPT_VERSION`, and `MAX_JUDGE_QUESTION_WORDS` for the compact topic, answer, and move context and the two-line judge protocol.
**Use instead of:** building a follow-up prompt or duplicating live verdicts in a session.
**Added by:** spec 11.

### `viva-judge-stream`
`server/src/viva/live/judgeStream.ts` — Exports `createJudge`, `Judge`, `JudgeDeps`, `JudgeOptions`, `JudgeRun`, `JudgeTiming`, `JudgeErrorCode`, and `DEFAULT_JUDGE_TIMEOUT_MS`. A run exposes `markCommitted()`, `cancel()`, and epoch millisecond `timing.startedAt`, `timing.firstTokenAt`, and `timing.headerAt`.
**Use instead of:** issuing a judge request or parsing header and text deltas in the socket.
**Added by:** spec 11.

### `viva-judge-events`
`server/src/viva/live/judgeStream.ts` — Subscribe with `onHeader`, `onQuestionDelta`, `onQuestionChunkForSpeech`, `onDone`, and `onError`. Each subscription replays earlier payloads for that event, then receives live ones. Subscribe to the header before routing question text or speech, and subscribe to completion after attaching the question handlers. Each subscription returns an unsubscribe function. Terminal errors are `BAD_HEADER`, `BAD_QUESTION`, `TIMEOUT`, `PROVIDER_ERROR`, and `CANCELLED`. The SDK events consumed are `response.output_text.delta`, `response.completed`, `error`, `response.failed`, `response.incomplete`, `response.refusal.delta`, and `response.refusal.done`.
**Use instead of:** buffering OpenAI events or defining provider event names in voice output.
**Added by:** spec 11.

### `viva-speculative-judge`
`server/src/viva/live/speculativeJudge.ts` — Exports `createSpeculativeJudge`, `SpeculativeJudgeOptions`, `CommittedJudgeRun`, `DEFAULT_SPECULATE_MIN_TURN_PROBABILITY`, and `SPECULATION_STABILITY_MS`. Bind the turn's context in the judge callback and create a controller per answer. Feed `onPartial(text, turnProbability)` and call `onFinal(text)` to select and mark the returned run committed. The returned run has `speculative` for timing. `cancel()` clears pending speculation and aborts active work.
**Use instead of:** tracking stable partials, comparing committed text, or manually replacing a speculative request in the socket.
**Added by:** spec 11.

### `viva-judge-default`
`server/src/viva/live/judge.default.ts` — Exports `judge` with the shared OpenAI client, system clock, `VIVA_LIVE_MODEL`, and `VIVA_JUDGE_TIMEOUT_MS`.
**Use instead of:** configuring production OpenAI judge requests in a session.
**Added by:** spec 11.

### `viva-live-judge-tests`
`server/tests/vivaJudgeStream.test.ts`, `server/tests/vivaSpeculativeJudge.test.ts` — Exercise prompt inputs, streamed parsing and speech boundaries, timeouts, cancellation, and speculative transcript changes using fakes.
**Use instead of:** calling a live provider to exercise judge protocol or lifecycle logic.
**Added by:** spec 11.

## 12 Marking service

### `viva-marking-prompt`
`server/src/viva/marking/markingPrompt.ts` — `buildMarkingPrompt`, `MARKING_PROMPT_VERSION`, and `MarkingRepair` assemble the numbered transcript, frozen guide, and optional quote repair data for the version 4 marking request.
**Use instead of:** constructing a second marking prompt in the job or report. **Added by:** spec 12.

### `viva-mark-attempt`
`server/src/viva/marking/markAttempt.ts` — `markAttempt(deps)(input)`, `MarkAttemptDeps`, and `MarkAttemptInput` validate the model result, repair quotes once, compute the score through `scoreAttempt`, and save a `PROCESSING` evaluation as `READY` for the matching generation and lease. Callers can pass `{ attemptId }`. Queue workers pass `{ attemptId, generation }` so stale jobs also skip before the model call. Write `timing.batchSttFallback: true` on student answers that used batch STT.
**Use instead of:** calling the marking model, computing the score, or writing the result in the queue handler. **Added by:** spec 12.

### `viva-mark-attempt-default`
`server/src/viva/marking/markAttempt.default.ts` — `markAttempt(input)` wires the existing Prisma and OpenAI clients, configured marking model, and system clock to the service.
**Use instead of:** setting up provider or database clients in marking callers. **Added by:** spec 12.

### `viva-mark-attempt-tests`
`server/tests/vivaMarkAttempt.test.ts` — Covers marking requests, scoring, quote repair, review reasons, and stale generation and lease guards with injected fakes and the shared fixtures.
**Use instead of:** calling live OpenAI or PostgreSQL from the marking unit suite. **Added by:** spec 12.

## 13 Client app shell and shared components

### `viva-app-shell`
`client/src/layouts/AppShell.tsx` — `AppShell()` renders the authenticated outlet, responsive role navigation, course selector and account controls.
**Use instead of:** a separate sidebar or per-page course selector.
**Added by:** spec 13.

### `viva-shell-model`
`client/src/lib/shellModel.ts` — `initials(name)`, `attentionBadgeText(count)` and `shellNav(role, classroomId?, attentionCount?)` produce account initials, badge text and role navigation.
**Use instead of:** deriving initials or rebuilding role navigation in the views.
**Added by:** spec 13.

### `viva-button`
`client/src/components/viva/ui/Button.tsx` — `Button({ variant?, size?, ...nativeButtonProps | ...routerLinkProps })` supports primary, blue, secondary, ghost and danger with sm, md and lg sizes.
**Use instead of:** restyling buttons or links that perform actions.
**Added by:** spec 13.

### `viva-badge`
`client/src/components/viva/ui/Badge.tsx` — `Badge({ children, tone?, dot?, className? })` renders neutral, blue, red or outline status pills with an optional dot.
**Use instead of:** hand-built status or attention badges.
**Added by:** spec 13.

### `viva-verdict-mark`
`client/src/components/viva/ui/VerdictMark.tsx` — `VerdictMark({ verdict, decorative? })` renders the approved verdict shape with an accessible label by default.
**Use instead of:** colored squares or dots without an accessible verdict.
**Added by:** spec 13.

### `viva-verdict-label`
`client/src/components/viva/ui/VerdictMark.tsx` — `VerdictLabel({ verdict })` renders the verdict shape beside its name.
**Use instead of:** separate name and mark lookups.
**Added by:** spec 13.

### `viva-topic-bar`
`client/src/components/viva/ui/TopicBar.tsx` — `TopicBar({ understood, partly, notUnderstood, index? })` displays the three proportional verdict counts with accessible text and optional row stagger.
**Use instead of:** calculating and styling topic verdict segments in each screen.
**Added by:** spec 13.

### `viva-score-text`
`client/src/components/viva/ui/ScoreText.tsx` — `ScoreText({ score, fallback?, size? })` formats a nullable score out of 10 at regular or report size and colors scores below 5 red.
**Use instead of:** per-screen score formatting and threshold styles.
**Added by:** spec 13.

### `viva-notice`
`client/src/components/viva/ui/Notice.tsx` — `Notice({ tone?, title, children?, icon?, spinning?, actions? })` wraps Feedback with neutral, blue or red presentation.
**Use instead of:** building separate progress and error alerts.
**Added by:** spec 13.

### `viva-card`
`client/src/components/viva/ui/Card.tsx` — `Card({ className?, ...divProps })` gives content a bordered, raised surface.
**Use instead of:** repeating surface, border, rounding and shadow classes.
**Added by:** spec 13.

### `viva-spinner`
`client/src/components/viva/ui/Spinner.tsx` — `Spinner({ label? })` renders a token-timed spinner, decorative without a label.
**Use instead of:** independent loading animations.
**Added by:** spec 13.

### `viva-avatar`
`client/src/components/viva/ui/Avatar.tsx` — `Avatar({ name, size? })` displays initials in a small or large circle next to an account name.
**Use instead of:** inline avatar initials and styling.
**Added by:** spec 13.

### `viva-segmented-filter`
`client/src/components/viva/ui/SegmentedFilter.tsx` — `SegmentedFilter({ label, options, value, onChange })` renders a controlled filter group with options shaped as `{ value, label, count? }`.
**Use instead of:** hand-built segmented filter buttons.
**Added by:** spec 13.

### `viva-page-head`
`client/src/components/viva/ui/PageHead.tsx` — `PageHead({ title, breadcrumbs?, meta?, actions? })` composes the existing Breadcrumbs and PageHeader with Viva type and spacing.
**Use instead of:** rebuilding the page heading hierarchy around each title.
**Added by:** spec 13.

### `viva-section-head`
`client/src/components/viva/ui/SectionHead.tsx` — `SectionHead({ title, id?, children? })` pairs a section heading with optional helper text, a legend or controls.
**Use instead of:** styling individual section headings and right-hand content.
**Added by:** spec 13.

### `viva-empty-block`
`client/src/components/viva/ui/EmptyBlock.tsx` — `EmptyBlock({ title, description, action? })` wraps the existing EmptyState with Viva spacing and type.
**Use instead of:** a second empty-state layout.
**Added by:** spec 13.

### `viva-progress-segments`
`client/src/components/viva/ui/ProgressSegments.tsx` — `ProgressSegments({ done, total, missed?, index? })` shows completed, missed and pending interviews with accessible counts and optional row stagger.
**Use instead of:** building a separate assignment completion bar.
**Added by:** spec 13.

### `viva-ui-exports-and-styles`
`client/src/components/viva/ui/index.ts`, `motion.css` and `product-wrappers.css` — Exports the shared components and supplies token-backed motion and scoped styles for wrapped product components.
**Use instead of:** duplicating Viva motion or changing the legacy product components for an individual screen.
**Added by:** spec 13.

### `viva-shell-model-tests`
`client/tests/shellModel.test.ts` — Covers initials, the teacher attention badge, classroom links and student-only navigation.
**Use instead of:** requiring a browser to verify the shell's pure rules.
**Added by:** spec 13.

## 14 Prepared audio store

### `viva-prepared-phrases`
`server/src/viva/audio/phrases.ts` — `PHRASES` defines `greeting`, `ack_1`, `ack_2`, `ack_3`, `ack_4`, `take_your_time`, `generic_probe_why`, `generic_probe_more`, `repeat_question`, `closing`, and `time_closing`.
**Use instead of:** hardcoding fixed examiner speech in the live session.
**Added by:** spec 14.

### `viva-prepared-audio-store`
`server/src/viva/audio/preparedAudio.ts` — `createPreparedAudioStore(deps)` and `PreparedAudioDeps` define the shared injectable store. The individual factories `ensureGlobalPhrases(deps)()`, `prepareAssignmentAudio(deps)({ assignmentId, guide })`, and `loadAssignmentAudio(deps)({ assignmentId })` expose the same operations. Preparation reuses clips by text hash and voice. Loading returns a voice-scoped map of fixed phrases and `topic_opener:<topicId>` MP3 buffers.
**Use instead of:** synthesizing fixed speech live or retrieving each clip in the socket.
**Added by:** spec 14.

### `viva-prepared-audio-default`
`server/src/viva/audio/preparedAudio.default.ts` — Exports `ensureGlobalPhrases()`, `prepareAssignmentAudio({ assignmentId, guide })`, and `loadAssignmentAudio({ assignmentId })` from one store wired to Prisma, the configured TTS provider, and private storage.
**Use instead of:** configuring audio storage, provider credentials, or a separate playback cache in callers.
**Added by:** spec 14.

### `viva-prepared-audio-tests`
`server/tests/vivaPreparedAudio.test.ts` — Covers clip reuse, guide revisions, retries, concurrency, duration metadata, and cached loading with injected fakes.
**Use instead of:** calling a live provider or database in the prepared-audio unit suite.
**Added by:** spec 14.

## 15 Assignment create and prepare API

### `viva-assignment-routes`
`server/src/routes/vivaAssignment.route.ts` — `vivaAssignmentRouter(send)` builds the production router for mounting under `/api`. It exposes POST `/classrooms/:classroomId/viva-assignments`, POST `/viva-assignments/:id/pdf` and POST/GET `/viva-assignments/:id/prepare`. `createVivaAssignmentRouter({ service, auth, pdfUpload })` provides the same routing with injected dependencies.
**Use instead of:** defining a second router or queue client for assignment creation and preparation.
**Added by:** spec 15.

### `viva-assignment-controller`
`server/src/controllers/vivaAssignment.controller.ts` — `createVivaAssignmentController(service)` validates requests and maps service failures to HTTP. Errors include `VALIDATION_ERROR` (400), `INVALID_STUDENTS` (422), `NOT_ENOUGH_TIME` (422 with minute details), `FORBIDDEN` (403), `NOT_FOUND` (404), `PDF_REQUIRED` (400 for upload, 409 for prepare), `PDF_NO_TEXT` and `PDF_TEXT_UNREADABLE` (422), `ASSIGNMENT_LOCKED` and `ASSIGNMENT_CHANGED` (409), and `PREPARE_QUEUE_UNAVAILABLE` (503). The reused middleware supplies `UPLOAD_INVALID` (400) and `RATE_LIMITED` (429).
**Use instead of:** inline assignment DTO validation or error mapping in routes.
**Added by:** spec 15.

### `viva-assignment-service`
`server/src/viva/assignments/createAssignment.ts` — `createVivaAssignmentService(deps)` exposes `create`, `uploadPdf`, `startPrepare`, and `getPrepareStatus`, with the `VivaAssignmentDeps`, `VivaAssignmentService`, `PrepareQueueSender`, and `VivaAssignmentError` exports. It applies slot capacity and approved membership, stores PDFs using staged asset operations, and claims a preparation start before sending the job after commit.
**Use instead of:** writing assignment drafts or preparation state and sending jobs in HTTP handlers.
**Added by:** spec 15.

### `viva-prepare-status`
`server/src/viva/assignments/prepareStatus.ts` — `toPrepareStatus(record)` maps persisted preparation state and errors to the five-step polling DTO.
**Use instead of:** deriving a separate list of steps for each preparation endpoint.
**Added by:** spec 15.

### `viva-assignment-api-tests`
`server/tests/vivaCreateAssignment.test.ts` — Mounts the assignment routes on Express with fake auth and database, the real multipart middleware, and injected extraction, storage, and queue dependencies.
**Use instead of:** requiring provider credentials or a database for the assignment API unit tests.
**Added by:** spec 15.

## 16 Teacher read API: home, class view, topics

### `viva-teacher-read-routes`
`server/src/routes/teacherResults.route.ts` — `teacherResultsRouter()` wires production dependencies. `createTeacherResultsRouter({ auth, service })` mounts GET `/teacher/home`, GET `/viva-assignments/:id/class`, and GET `/viva-assignments/:id/topics` for use under `/api`.
**Use instead of:** registering separate teacher read handlers or wiring authorization in callers.
**Added by:** spec 16.

### `viva-teacher-read-controller`
`server/src/controllers/teacherResults.controller.ts` — `createTeacherResultsController(service)` validates query and path inputs, forwards the authenticated user ID, and maps service failures to HTTP responses.
**Use instead of:** parsing teacher read requests or mapping their failures in the router.
**Added by:** spec 16.

### `viva-teacher-home`
`server/src/viva/results/teacherHome.ts` — `buildTeacherHome(assignments, now)` computes assignment summaries and puts attention items in priority order. `createTeacherResultsService(deps)` authorizes the classroom owner and loads the data for all three views.
**Use instead of:** recomputing attention order or selecting teacher result data in controllers or on the client.
**Added by:** spec 16.

### `viva-class-view`
`server/src/viva/results/classView.ts` — `buildClassView(assignment, now)` computes the gradebook, topic statistics, common mistakes, and score distribution. `summarizeTeacherAssignment(assignment, now)` shares participant and assignment summaries with teacher home. `TeacherAssignmentRow` and `TeacherParticipantRow` describe the loaded inputs.
**Use instead of:** deriving effective grades, statuses, or class statistics independently across teacher views.
**Added by:** spec 16.

### `viva-topics-view`
`server/src/viva/results/topicsView.ts` — `readTeacherTopicGuide(value)` validates the stored guide with the shared schema. `buildTopicsView(guide, pdfName)` returns the teacher-facing guide with internal probe ideas omitted.
**Use instead of:** exposing the stored guide directly or reimplementing its projection.
**Added by:** spec 16.

### `viva-teacher-read-tests`
`server/tests/vivaClassView.test.ts` and `server/tests/vivaTeacherHome.test.ts` — Exercise the pure aggregators, loader authorization, and all three Express routes using fixtures and fakes.
**Use instead of:** requiring a database or provider credentials for teacher read unit tests.
**Added by:** spec 16.

## 17 Student slot and join API

### `viva-student-routes`
`server/src/routes/studentViva.route.ts` — `studentVivaRouter()` wires production auth, Prisma, reservation, and ticket issuance. `createStudentVivaRouter({ auth, list, join })` mounts GET `/student/viva` and POST `/student/viva/:assignmentId/join` for use under `/api`. The POST uses the shared 10-per-minute user limiter.
**Use instead of:** registering separate student slot and join routes or adding another rate limiter.
**Added by:** spec 17.

### `viva-student-controller`
`server/src/controllers/studentViva.controller.ts` — `createStudentVivaController({ list, join })` guards the student role, validates path parameters, and maps join errors to HTTP while keeping ticket responses out of caches.
**Use instead of:** parsing student join requests or translating errors in the router.
**Added by:** spec 17.

### `viva-student-interviews`
`server/src/viva/student/studentInterviews.ts` — `createStudentInterviews({ db, now })(studentId)` loads assigned Viva slots across active classroom memberships. `buildStudentInterviews(rows, now)` projects the current slot, student-visible state and completed duration. `studentInterviewSelect`, `studentInterviewWhere`, `activeStudentGrant`, `finishedStudentAttempt`, `canResumeStudentAttempt`, and `studentJoinWindow` share the list and join rules.
**Use instead of:** querying teacher results or deriving slot state independently in student API handlers.
**Added by:** spec 17.

### `viva-student-join`
`server/src/viva/student/joinInterview.ts` — `createJoinInterview(deps)({ assignmentId, studentId })` gates access to the latest slot and returns the shared reservation's START ticket or issues a RESUME ticket using the current socket epoch. `StudentJoinError` carries the client-facing error code and HTTP status.
**Use instead of:** creating attempts, minting custom socket tokens, or reimplementing student join checks.
**Added by:** spec 17.

### `viva-student-interview-tests`
`server/tests/vivaStudentInterviews.test.ts` — Exercises card and window rules, ticket delegation, and the Express routes with injected fakes.
**Use instead of:** requiring a database or provider credentials for student slot and join unit tests.
**Added by:** spec 17.

## 18 Report, score override, review, new slot API

### `viva-attempt-report-routes`

`server/src/routes/attemptReport.route.ts` — `attemptReportRouter()` wires production dependencies for mounting under `/api`. `createAttemptReportRouter({ auth, service })` handles GET `/viva-attempts/:attemptId/report`, POST `/viva-attempts/:attemptId/score`, POST `/viva-attempts/:attemptId/review/resolve`, POST `/viva-participants/:participantId/new-slot`, and POST `/viva-attempts/:attemptId/mark/retry`.
**Use instead of:** registering separate report or teacher action routes.
**Added by:** spec 18.

### `viva-attempt-report-controller`

`server/src/controllers/attemptReport.controller.ts` — `createAttemptReportController(service)` validates request inputs, checks the teacher role, and maps service errors to HTTP responses.
**Use instead of:** score validation or report error handling in the router.
**Added by:** spec 18.

### `viva-student-report-builder`

`server/src/viva/results/studentReport.ts` — `buildStudentReport(row)` projects the frozen guide, transcript, and marking rows into `StudentReport`. It adds ordered topic verdicts, a probing trail with verified highlights, and the full transcript.
**Use instead of:** rebuilding topic verdicts, quote offsets, or probe trails in another API layer.
**Added by:** spec 18.

### `viva-teacher-report-actions`

`server/src/viva/results/teacherActions.ts` — `createAttemptReportService({ db, canTeach, now })` authorizes the classroom owner and exposes `getReport`, `setScore`, `resolveReview`, `newSlot`, and `retryMarking`. `AttemptReportError` carries client-facing error codes.
**Use instead of:** writing teacher overrides, review resolutions, retake grants, or marking outbox events in controllers.
**Added by:** spec 18.

### `viva-report-api-tests`

`server/tests/vivaStudentReport.test.ts` and `server/tests/vivaTeacherActions.test.ts` — Exercise report projection and the Express routes with shared fixtures, fake authorization, and an injected database.
**Use instead of:** opening a database connection to verify report formatting or teacher route behavior.
**Added by:** spec 18.

## 19 Prepare-assignment job

### `viva-prepare-assignment-job`
`server/src/viva/jobs/prepareAssignment.ts` — `createPrepareAssignment(deps)(payload)` validates the queue payload, resumes from persisted preparation checkpoints, and publishes the assignment. `PrepareAssignmentDeps` is the test seam. `PrepareAssignmentErrorCode` covers `PDF_NO_TEXT`, `GUIDE_INVALID`, `TTS_FAILED`, `NOT_ENOUGH_TIME`, and `UNKNOWN`. `MAX_PREPARE_ATTEMPTS` is 3.
**Use instead of:** reimplementing guide, audio, scheduling, or publication orchestration in the worker.
**Added by:** spec 19.

### `viva-prepare-assignment-default`
`server/src/viva/jobs/prepareAssignment.default.ts` — `prepareAssignment(job.data)` wires the shared Prisma, private PDF storage, guide, audio, and scheduler dependencies. `prepareAssignmentRetryOptions` provides the pg-boss retry settings for queue registration.
**Use instead of:** recreating production dependencies or setting up retries inside the handler.
**Added by:** spec 19.

### `viva-prepare-assignment-tests`
`server/tests/vivaPrepareAssignment.test.ts` — Covers step order and publication, checkpoint recovery, error classification, and duplicate and stale jobs with injected fakes.
**Use instead of:** calling live providers or a database to verify preparation orchestration.
**Added by:** spec 19.

## 20 Voice output pipeline

### `viva-voice-output`
`server/src/viva/audio/voiceOutput.ts` — `createVoiceOutput(deps)` takes `VoiceOutputDeps` and sends `VoiceOutputFrame` objects or MP3 buffers in order. `playClip(key)` returns an audio ID. `startStream()` returns `audioId`, `pushText(text)`, `finish()` (a promise for `VoiceOutputTiming` once frame delivery ends), and `cancel()`. `getTiming(audioId)` reads the first binary send time and fallback flag. `waitPlayed(audioId)` resolves to the epoch millisecond recorded by `notePlayed(audioId)`, or `undefined` on timeout, cancellation, or silence. `nextAck()` rotates the prepared acknowledgements. `cancelAll()` drops pending output and releases playback waiters. A new clip can be queued after cancellation.
**Use instead of:** sending examiner audio directly from a live session or tracking playback acknowledgements in a second queue.
**Added by:** spec 20.

### `viva-voice-output-tests`
`server/tests/vivaVoiceOutput.test.ts` — Exercises frame order, early streaming, fallback, cancellation, timeouts, timing, and acknowledgement rotation with fake TTS, transport, and timers.
**Use instead of:** calling a speech provider or opening a WebSocket to test the server voice output queue.
**Added by:** spec 20.

## 21 Mark-attempt job and attempt completion

### `viva-complete-attempt`
`server/src/viva/jobs/completeAttempt.ts` — `completeAttempt(deps)({ attemptId, reason })` closes the attempt, assigns a primary attempt when empty, and queues a marking generation in a single transaction. `abandonedAttemptWhere(now)` supplies the shared expiry predicate for the sweep's scan and conditional write.
**Use instead of:** writing attempt completion or marking outbox rows from the socket.
**Added by:** spec 21.

### `viva-mark-attempt-job`
`server/src/viva/jobs/markAttemptJob.ts` — `markAttemptJob({ db, mark })(job.data)` validates and claims a queued generation, calls the shared marking service, and records failure after three failed attempts. `markAttemptRetryOptions` sets pg-boss retry and expiry policy.
**Use instead of:** invoking the marking provider directly from the worker or implementing retry counters there.
**Added by:** spec 21.

### `viva-abandoned-sweep`
`server/src/viva/jobs/sweepAbandoned.ts` — `sweepAbandoned({ db, boss })({ now })` completes expired Viva attempts and atomically requeues stale evaluations whose current generation has no pending outbox row or live queue job. Returns `{ abandoned, requeued }`.
**Use instead of:** a separate abandonment transition or a periodic unconditional marking redispatch.
**Added by:** spec 21.

### `viva-outbox-dispatch`
`server/src/jobs/outboxDispatcher.ts` — `dispatchEvaluationOutbox(boss, limit?)` uses the existing row claim to route Viva and legacy evaluation events to their queues. `createEvaluationOutboxDispatcher({ db, boss, now })` exposes the same dispatch for unit tests.
**Use instead of:** a dedicated Viva marking outbox or dispatcher.
**Added by:** spec 21.

### `viva-mark-attempt-job-tests`
`server/tests/vivaCompleteAttempt.test.ts`, `server/tests/vivaMarkAttemptJob.test.ts` — Cover completion reasons and rollback, idempotency, primary attempt preservation, job claims and retries, dispatch routing, and abandoned/stuck recovery.
**Use instead of:** calling providers or a database to verify marking orchestration.
**Added by:** spec 21.

## 22 Live interview socket session

### `viva-live-session`
`server/src/viva/live/session.ts` — `createSession(context, deps)` orchestrates the live interview with injected policy, STT, judge, voice, clock, and persistence. `VivaSession` exposes `start`, `binary`, `speechStart`, `answerDone`, `audioPlayed`, `finishing`, `leave`, and `disconnect`. `SessionFrame`, `SessionContext`, `SessionDeps`, `SessionMessage`, and `StoredSessionMessage` describe its boundaries.
**Use instead of:** managing topic turns, provider cancellation, transcript sequencing, or the interview clock in a transport.
**Added by:** spec 22.

### `viva-socket`
`server/src/websocket/viva.socket.ts`, `server/src/index.ts` — `createVivaSocketHandler(services)` validates frames and manages the hello timeout, heartbeat, socket lease renewal, and disconnect. The server mounts it at `/ws/interview`. `VivaSocketServices` and `VivaSocketClaim` describe the activation seam, and `VivaSocketError` carries a public protocol error.
**Use instead of:** adding another WebSocket handler for student Viva interviews.
**Added by:** spec 22.

### `viva-socket-services`
`server/src/viva/live/session.default.ts` — `createVivaSessionServices(deps)` claims single-use tickets and their epochs, freezes the topic guide, restores transcripts on resume, and fences message appends and completion by socket ownership. `vivaSocketServices` wires the shared production dependencies.
**Use instead of:** building production session dependencies or duplicating the Viva activation and lease adapter.
**Added by:** spec 22.

### `viva-live-session-tests`
`server/tests/vivaSession.test.ts` — Drives session orchestration, time limits, replay, activation, and the WebSocket protocol with fake providers, storage, and a virtual clock.
**Use instead of:** requiring provider keys or a database for live-session unit coverage.
**Added by:** spec 22.

## 23 Backend wiring and old engine removal

### `viva-http-mounts`
`server/src/app.ts` — Mounts the Viva assignment, teacher results, attempt report, and student Viva routers under `/api`. The preparation route sends assignment-keyed jobs through pg-boss.
**Use instead of:** separate Express mounts or queue producers for each Viva entry point.
**Added by:** spec 23.

### `viva-worker-registration`
`server/src/jobs/worker.ts` — Registers `viva.prepare-assignment` and `viva.mark-attempt` with their existing retry policies. Runs the Viva recovery sweep, shared outbox dispatch, and asset deletion reconciliation.
**Use instead of:** a second worker or a separate recovery and dispatch loop.
**Added by:** spec 23.

### `viva-runtime-config`
`server/src/config/env.ts`, `server/.env.example` — Validate and document the Viva settings and share the queue database connection selection between the HTTP producer and worker.
**Use instead of:** introducing a second environment schema or a second queue URL fallback.
**Added by:** spec 23.

### `viva-wiring-tests`
`server/tests/vivaWiring.test.ts` — Exercises the app with service fakes and through production router assembly, checking unauthenticated and retired routes and environment validation.
**Use instead of:** connecting to PostgreSQL or providers to verify the HTTP mounts and environment rules.
**Added by:** spec 23.

### `current-viva-pipeline`
`docs/CURRENT_PIPELINE.md` — Describes preparation, live interviews, marking, and backend startup.
**Use instead of:** the retired assessment-plan and adaptive interview workflow.
**Added by:** spec 23.

### `retired-assignment-engine`
`server/src/`, `server/tests/` — Removed the following files from the previous assignment flow.
**Use instead of:** the mounted Viva routers, ticketed Viva session, and preparation and marking jobs.
**Added by:** spec 23.

| Directory | Deleted files |
| --- | --- |
| `server/src/routes/` | `assignment.route.ts`, `result.route.ts`, `student.route.ts` |
| `server/src/controllers/` | `result.controller.ts`, `student.controller.ts`, `studentAttempt.controller.ts` |
| `server/src/websocket/` | `assignment.socket.ts` |
| `server/src/jobs/` | `attemptReconciliation.ts`, `evaluation.worker.ts`, `reconciliation.ts` |
| `server/src/services/` | `assignmentBlueprint.service.ts`, `assignmentInterviewer.service.ts`, `attemptActivation.service.ts`, `attemptAnalysis.service.ts`, `conceptAnalysis.service.ts`, `conceptScoring.service.ts`, `evaluation.service.ts`, `evaluationOutbox.service.ts` |
| `server/src/services/adaptive/` | `adaptiveInterview.service.ts`, `conceptSelector.service.ts`, `interviewPolicy.service.ts`, `interviewTimer.service.ts`, `questionResolver.service.ts`, `seededRandom.ts`, `turnController.service.ts`, `types.ts` |
| `server/src/schemas/` | `evaluation.schema.ts` |
| `server/tests/` | `adaptiveInterview.test.ts`, `aiProviderContracts.test.ts`, `assignmentInterviewer.test.ts`, `assignmentSocket.test.ts`, `attemptGate.test.ts`, `attemptReviewProjection.test.ts`, `conceptScoring.test.ts`, `evaluationValidation.test.ts` |
| `server/tests/fixtures/` | `oralAssessment.ts` |

## 24 Live voice hook (client)

### `viva-voice-hook`
`client/src/hooks/useVivaVoice.ts` — `useVivaVoice({ assignmentId })` returns the current `phase`, question and caption with their final flags, zero-based topic progress, elapsed seconds, microphone level, playback status, end reason, error, `showYourTurn`, and `canAnswerDone`. Call `start()` from the Start interview button, `answerDone()` to commit an answer, and `leave()` to request completion. The hook owns the join tickets, WebSocket, heartbeat, reconnect window, microphone, and cleanup.
**Use instead of:** managing live interview resources or calling the join endpoint from the page.
**Added by:** spec 24.

### `viva-session-reducer`
`client/src/lib/vivaSessionReducer.ts` — `parseVivaFrame`, `initialVivaSession`, `vivaSessionReducer`, and `vivaSessionFlags` validate incoming JSON, assemble question text, track partial and final captions, restore topic progress, and derive the listening controls. Exports `VivaSessionState`, `VivaPhase`, `VivaEndReason`, `MicLevel`, `VivaServerFrame`, and `VivaSessionEvent`.
**Use instead of:** parsing server frames or rebuilding session transitions and listening guards in the live page.
**Added by:** spec 24.

### `viva-mp3-playback`
`client/src/lib/mp3Playback.ts` — `createMp3Playback` takes a Web Audio context and callbacks for completion, pending audio, playback changes, and errors. It queues `start(audioId)`, `append(bytes)`, and `end(audioId)` input, supports `interruptIncomplete()` when closing interrupts a stream, and cleans up with `stopAll()`.
**Use instead of:** assembling MP3 blobs, handling Media Source, or acknowledging examiner audio in a view.
**Added by:** spec 24.

### `viva-client-session-tests`
`client/tests/vivaSessionReducer.test.ts` — Covers session transitions, wire-field filtering, and ordered streaming and buffered playback with browser API fakes.
**Use instead of:** depending on microphone hardware or a running service for these unit checks.
**Added by:** spec 24.

## 25 Teacher home page

### `viva-teacher-home-page`
`client/src/pages/teacher/Home.tsx` — Renders the selected course's attention items and assignment table, and runs teacher actions through the shared Viva API and query cache.
**Use instead of:** building a separate assignment dashboard or attention list for teachers.
**Added by:** spec 25.

### `viva-teacher-home-model`
`client/src/lib/teacherHomeModel.ts` — Exports `attentionRow`, `assignmentRow`, `teacherHomePollInterval`, `missedParticipantIds`, `firstFlaggedAttemptId`, and `failedMarkingAttemptIds` for display and action targets.
**Use instead of:** repeating attention and assignment display rules or matching student names to action targets.
**Added by:** spec 25.

### `viva-teacher-home-model-tests`
`client/tests/teacherHomeModel.test.ts` — Covers attention mapping, assignment badges, dates, null median display, polling, and action target selection.
**Use instead of:** requiring a running application to verify the view model.
**Added by:** spec 25.

## 26 New assignment and preparing page

### `viva-new-assignment-page`
`client/src/pages/teacher/NewAssignment.tsx` — Renders the course-aware assignment form, approved-student picker, live capacity estimate, and PDF upload with progress and inline errors. Reuses a saved draft when retrying the same create details.
**Use instead of:** building another teacher form or coordinating Viva assignment and PDF requests from a later page.
**Added by:** spec 26.

### `viva-prepare-progress-page`
`client/src/pages/teacher/PrepareProgress.tsx` — Polls the assignment's preparation status, presents the five steps and their details, and exposes retry and open-assignment actions.
**Use instead of:** building another preparation checklist or poller for the teacher flow.
**Added by:** spec 26.

### `viva-new-assignment-model`
`client/src/lib/newAssignmentModel.ts` — Exports `validateAssignment`, `estimateCapacity`, `hours`, `capacityError`, `capacityShortfall`, `prepareSteps`, `preparePollInterval`, and `AssignmentErrors` for validation, schedule estimates, and preparation display.
**Use instead of:** calculating capacity or deriving preparation states inline in teacher pages.
**Added by:** spec 26.

### `viva-new-assignment-model-tests`
`client/tests/newAssignmentModel.test.ts` — Exercises capacity and exact shortfall, form validation, preparation step ordering, and polling transitions.
**Use instead of:** relying on a live assignment setup to check the pure form and preparation rules.
**Added by:** spec 26.

## 27 Assignment class view page

### `viva-assignment-class-page`
`client/src/pages/teacher/AssignmentClass.tsx` — Displays assignment attention notices, topic understanding, score distribution, and the student gradebook with report links and retake actions.
**Use instead of:** building another class-level gradebook or coordinating missed-slot requests in a second teacher screen.
**Added by:** spec 27.

### `viva-class-view-model`
`client/src/lib/classViewModel.ts` — Exports `studentFilterOptions`, `visibleStudents`, `histogramHeights`, `topicCountsLabel`, `shortTopicLabel`, and `classViewPollInterval` for the assignment gradebook.
**Use instead of:** reimplementing class filters, score ordering, chart scaling, topic labels, or polling rules in a component.
**Added by:** spec 27.

### `viva-class-view-model-tests`
`client/tests/classViewModel.test.ts` — Covers student filters, score and name ordering, chart heights, topic labels, and active-interview polling with the Node unit runner.
**Use instead of:** starting the app or calling a live API to verify pure class-view rules.
**Added by:** spec 27.

## 28 Student report page

### `viva-student-report-page`
`client/src/pages/teacher/StudentReport.tsx` — Renders the teacher's attempt report, score override, review and marking controls, and full transcript.
**Use instead of:** building another attempt results screen or coordinating report actions outside this page.
**Added by:** spec 28.

### `viva-probe-trail`
`client/src/components/viva/ProbeTrail.tsx` — Renders the report's ordered questions, original answers with verified highlight ranges, and steps where understanding broke.
**Use instead of:** finding evidence quotes or rebuilding the question and answer trail in a teacher view.
**Added by:** spec 28.

### `viva-student-report-model`
`client/src/lib/studentReportModel.ts` — Exports `highlightRuns`, `scoreOverrideLimits`, `validateScoreOverride`, `reviewReasonLabels`, `isUrdu`, `transcriptRuns`, and `reportPollInterval`.
**Use instead of:** splitting highlight offsets, validating score overrides, decoding review reasons, or detecting Urdu script in the report components.
**Added by:** spec 28.

### `viva-student-report-model-tests`
`client/tests/studentReportModel.test.ts` — Covers highlight boundaries and precedence, score and reason validation, review labels, Urdu runs, and the marking poll interval.
**Use instead of:** requiring a running application for the report's pure view logic tests.
**Added by:** spec 28.

## 29 Topics page (what the AI checks)

### `viva-topics-page`
`client/src/pages/teacher/Topics.tsx` — Shows the teacher's read-only PDF topic guide, source citations, understanding points, wrong beliefs, and opening questions with Urdu text support.
**Use instead of:** building a separate view of what the Viva examiner checks.
**Added by:** spec 29.

### `viva-topics-model`
`client/src/lib/topicsModel.ts` — Exports `orderTopics` for stable core-first ordering and `topicSourceLabel` for PDF source citations.
**Use instead of:** sorting guide topics or composing PDF citations in a component.
**Added by:** spec 29.

### `viva-topics-model-tests`
`client/tests/topicsModel.test.ts` — Covers stable ordering and numbered, named, and page-only PDF citations with the Node unit runner.
**Use instead of:** requiring a running application to verify the Topics page's display rules.
**Added by:** spec 29.

## 30 Student My interviews page

### `viva-my-interview-page`

`client/src/pages/student/MyInterview.tsx` — Shows the student's next slot, join or rejoin action, interview expectations, and other interviews, with loading, retry, and empty states.
**Use instead of:** building a second student interview list or scheduling view.
**Added by:** spec 30.

### `viva-my-interview-model`

`client/src/lib/myInterviewModel.ts` — Exports `nextInterview`, `formatInterviewSlot`, `interviewBoundary`, `interviewCountdown`, `interviewButton`, `interviewRowText`, and `resultsMessage` for student slot display and actions.
**Use instead of:** deriving student slot priority, countdowns, join presentation, or history text in components.
**Added by:** spec 30.

### `viva-my-interview-model-tests`

`client/tests/myInterviewModel.test.ts` — Covers next-slot selection, local date and time labels, countdown and closing boundaries, actions, and student status copy with the Node unit runner.
**Use instead of:** calling a live API to verify student interview presentation rules.
**Added by:** spec 30.

## 31 Student live interview page

### `viva-live-interview-page`
`client/src/pages/student/LiveInterview.tsx` — Composes the audio setup, live question and caption, topic progress, turn controls, inline leave confirmation, and connection and completion states using `useVivaVoice`.
**Use instead of:** implementing another student live screen or managing the voice session in a route.
**Added by:** spec 31.

### `viva-setup-check`
`client/src/components/viva/SetupCheck.tsx` — `SetupCheck({ onStart })` checks microphone access and input level, plays a test sound, and releases preview audio before starting. `MicrophoneLevel({ level })` renders an accessible input meter for both setup and live turns.
**Use instead of:** duplicating microphone setup prompts, the speaker test, or the level indicator.
**Added by:** spec 31.

### `viva-examiner-orb`
`client/src/components/viva/ExaminerOrb.tsx` — `ExaminerOrb({ mode })` renders the still, speaking, and thinking modes with token-backed motion and reduced-motion support.
**Use instead of:** a separate animation for examiner playback and thinking.
**Added by:** spec 31.

### `viva-live-view-model`
`client/src/lib/liveViewModel.ts` — `livePresentation(phase, isPlaying, showYourTurn)`, `topicProgressLabel(index, count)`, `interviewEnding(reason)`, and `OrbMode` define student-facing session presentation.
**Use instead of:** deriving session labels, playback animation, topic progress, or completion copy in a component.
**Added by:** spec 31.

### `viva-live-view-model-tests`
`client/tests/liveViewModel.test.ts` — Checks all session phases and end reasons, playback and turn cues, topic numbering, and student-facing copy with the Node unit runner.
**Use instead of:** calling a live interview service to verify presentation rules.
**Added by:** spec 31.

## 32 Client routing and old page removal

### `viva-client-routes`

`client/src/lib/vivaRoutes.ts` and `client/src/main.tsx` — `vivaPaths`, `vivaRoutes`, `roleHome`,
`legacyVivaRoutes`, and `legacyVivaRedirect` define the client paths, link builders, and role-specific redirects.
The router lazy-loads the eight pages behind the existing session and role guards and AppShell.
**Use instead of:** inline Viva page URLs or new authentication and role guards.
**Added by:** spec 32.

| Role | Canonical path | Page |
| --- | --- | --- |
| Teacher | `/teacher` | Assignments |
| Teacher | `/teacher/assignments/new` | New assignment |
| Teacher | `/teacher/assignments/:id/preparing` | Preparation |
| Teacher | `/teacher/assignments/:id` | Assignment class view |
| Teacher | `/teacher/assignments/:id/topics` | Topics |
| Teacher | `/teacher/attempts/:attemptId` | Student report |
| Student | `/student` | My interviews |
| Student | `/student/interviews/:assignmentId/live` | Live interview |

| Legacy path | Redirect |
| --- | --- |
| `/classrooms/:classroomId/assignments/new` | `/teacher/assignments/new?classroomId=:classroomId` |
| `/assignments/:id/edit`, `/assignments/:id/results` | `/teacher/assignments/:id` |
| `/attempts/:id` | `/teacher/attempts/:id` |
| `/student/assignments`, `/student/assignments/:id` | `/student` |
| `/student/attempts/:id/result` | `/student` |
| `/student/interviews`, `/student/interviews/:attemptId` | `/student` |

### `viva-client-route-tests`

`client/tests/vivaRoutes.test.ts` — Checks canonical path generation, encoded IDs, role homes, and all legacy
redirects, including course query and hash preservation.
**Use instead of:** running a browser to check pure path and redirect logic.
**Added by:** spec 32.

### `retired-client-assignment-flow`

`client/src/` and `client/tests/` — Removed the old assignment interview pages, voice hook, models, and their
orphaned tests. The assignment editor's private use of `apiPatch` was the helper's only use.
**Use instead of:** the removed pages and hook, use the routed Viva pages, `viva.api.ts`, and `useVivaVoice.ts`.
**Added by:** spec 32.

| Directory | Deleted files |
| --- | --- |
| `client/src/pages/teacher/` | `AssignmentEditor.tsx`, `AssignmentResults.tsx`, `AttemptDetail.tsx` |
| `client/src/pages/student/` | `Assignments.tsx`, `AssignmentDetail.tsx`, `Interview.tsx`, `Result.tsx` |
| `client/src/hooks/` | `useAssignmentInterviewVoice.ts` |
| `client/src/lib/` | `assignmentEditorModel.ts`, `assignmentInterviewError.ts` |
| `client/tests/` | `assignmentEditorModel.test.ts`, `assignmentInterviewError.test.ts` |

## 33 End-to-end suite

### `viva-e2e-workspace`
`client/playwright.config.ts`, `client/e2e/fixtures/workspace.ts` — Serve the built client in Chromium with fixture-only auth and a per-test, stateful HTTP route table. `setupWorkspace` records intercepted requests, and `requestKey` formats their method and path for assertions.
**Use instead of:** starting a server or adding separate login and API mocks to each browser test.
**Added by:** spec 33.

### `viva-e2e-data`
`client/e2e/fixtures/vivaData.ts`, `client/e2e/fixtures/A3_hash_tables.pdf` — Provide typed assignment, class, topic, report, student slot, and preparation payloads and an uploadable five-page hash table assignment.
**Use instead of:** duplicating Viva DTOs and related PDF, guide, and transcript data across browser tests.
**Added by:** spec 33.

### `viva-e2e-socket`
`client/e2e/fixtures/vivaSocket.ts`, `client/e2e/fixtures/silence.mp3` — `mockVivaSocket` scripts browser protocol connections, sends encoded silent audio, and records client frames. `startLiveInterview` runs the real setup with Chromium's fake microphone.
**Use instead of:** provider sockets, microphone hardware, and stubbing the Viva voice hook during browser tests.
**Added by:** spec 33.

### `viva-e2e-workflows`
`client/e2e/teacher-create.spec.ts`, `client/e2e/teacher-results.spec.ts`, `client/e2e/teacher-report.spec.ts`, `client/e2e/student-interview.spec.ts` — Drive teacher and student Viva workflows from the real routes through the mocked HTTP and socket boundaries.
**Use instead of:** the retired assignment-engine workflow suite.
**Added by:** spec 33.

### `viva-e2e-screen-checks`
`client/e2e/fixtures/screens.ts`, `client/e2e/a11y.spec.ts`, `client/e2e/visual.spec.ts`, `client/e2e/visual.spec.ts-snapshots/` — Open stable screen states for axe scans and track desktop and mobile visual baselines for five Viva screens.
**Use instead of:** the retired accessibility and visual specs or duplicate screenshot artifacts.
**Added by:** spec 33.

### `viva-e2e-scripts`
`client/package.json` — Runs the complete browser suite with `test:e2e` and exposes the workflow, accessibility, and visual subsets.
**Use instead of:** recreating the browser runner commands for each verification pass.
**Added by:** spec 33.

### `viva-e2e-regression-follow-ups`
`specs/35-live-topic-progress.md`, `specs/36-viva-title-typography.md` — Record the same-connection topic counter and production title cascade defects with their unit and browser verification handoffs.
**Use instead of:** separate reports for the defects named by the suite's `fixme` cases.
**Added by:** spec 33.

## 84 Live speech and judge probe

### `viva-live-probe`
`server/scripts/liveProbe.ts` — Streams recordings to the transcription service with several language and noise settings and times reply models, within two spending limits.
**Use instead of:** timing a provider by hand or writing a second probe.
**Added by:** spec 84.

## 85 Conversation contracts and settings

### `viva-coverage-contract`
`server/src/viva/contracts/coverage.ts` — Point statuses, tolerant reading of point updates, reply failure codes, answer endings, and the optional details stored in a message's `timing`.
**Use instead of:** reading `timing` JSON directly or adding a second status list.
**Added by:** spec 85.

### `viva-conversation-settings`
`server/src/config/env.ts` — `VIVA_WAIT_*`, `VIVA_REPLY_*` and `ELEVENLABS_STT_LANGUAGE`, checked at startup, shorter waits first.
**Use instead of:** constants for waits inside live modules.
**Added by:** spec 85.

## 86 Prepared follow-up for every understanding point

### `viva-point-follow-ups`
`server/src/viva/guide/generateTopicGuide.ts` — Writes, checks and repairs one recorded follow-up per understanding point in both languages. The clips are keyed `point_follow_up:<id>` and `point_follow_up_en:<id>`.
**Use instead of:** a generic "why?" question when the live reply fails.
**Added by:** spec 86.

### `viva-return-phrases`
`server/src/viva/audio/phrases.ts` — Phrase families `holding` (slow reply) and `revisit` (going back to a topic).
**Use instead of:** new fixed phrases in the session.
**Added by:** spec 86.

## 87 Answers transcribed in Hindi script

### `viva-hindi-script`
`server/src/viva/live/hindiScript.ts` — `toReadableText` writes Devanagari transcripts as Roman Urdu and restores English terms.
**Use instead of:** another transliteration map.
**Added by:** spec 87.

### `viva-turn-intent`
`server/src/viva/live/turnIntent.ts` — Matches requests such as "I don't know" in every script; also `endsUnfinished` and `isHesitation`.
**Use instead of:** regular expressions for requests elsewhere.
**Added by:** spec 87.

## 88 Automatic end-of-answer decision

### `viva-endpoint`
`server/src/viva/live/endpoint.ts` — Decides when an answer is over from new words and the provider's turn probability. `createSoundDetector` follows the room's noise level.
**Use instead of:** a silence timer or a loudness threshold in the session.
**Added by:** spec 88.

## 89 One transcription connection per interview

### `viva-transcript-session`
`server/src/viva/live/transcriptSession.ts` — One transcription connection for the whole interview, with keep-alive, renewal, replay after a drop, and the recorded answer for batch transcription.
**Use instead of:** opening a connection per answer.
**Added by:** spec 89.

### `continuous-stt`
`server/src/services/elevenLabsRealtimeStt.service.ts` — `openContinuousStt` is the raw connection in manual commit mode.
**Use instead of:** `new WebSocket` to the provider.
**Added by:** spec 89.

## 90 Understanding coverage tracker

### `viva-coverage`
`server/src/viva/live/coverage.ts` — What the student has shown per point, the next targets, plateau and stuck rules, and points worth a return visit.
**Use instead of:** counting questions or verdicts per topic.
**Added by:** spec 90.

## 91 Conversational examiner prompt and wording checks

### `viva-examiner-prompt`
`server/src/viva/live/examinerPrompt.ts` — The examiner's instructions and compact input, and `checkSpokenLine`, which checks the opening clause and the question separately.
**Use instead of:** another live prompt.
**Added by:** spec 91.

### `viva-wording`
`server/src/viva/live/wording.ts` — Shared checks for neutral, well-formed questions in both languages, and `fitText`.
**Use instead of:** copying question checks into guide or live code.
**Added by:** spec 91.

### `viva-hints`
`server/src/viva/live/hints.ts` — `revealsPoint` finds a question that gives away an understanding point.
**Use instead of:** a word list per topic.
**Added by:** spec 91.

## 92 Fair marking of points never asked

### `viva-unasked-points`
`server/src/viva/marking/unaskedPoints.ts` — Finds points the interview never raised because of time or a fault and sets them to `not_asked`.
**Use instead of:** letting the marking model decide what was asked.
**Added by:** spec 92.

## 93 Dig-deeper policy and interview length

### `viva-interview-budget`
`server/src/viva/live/interviewBudget.ts` — Target, soft and hard closing times for a guide, and the start of the one-minute notice.
**Use instead of:** fixed interview lengths.
**Added by:** spec 93.

### `viva-dig-deeper-policy`
`server/src/viva/live/policy.ts` — Pure rules for follow-ups, easier questions, leaving a topic, return visits and closing. `skipVisit` ends a visit with nothing new to ask.
**Use instead of:** topic decisions in the session.
**Added by:** spec 93.

## 94 Examiner reply stream

### `viva-examiner-turn`
`server/src/viva/live/examinerTurn.ts` — One streamed model call per answer: decision, checked spoken line, then point updates. `examinerTurn.default.ts` connects it to the configured model.
**Use instead of:** calling the model from the session.
**Added by:** spec 94.

### `viva-replay-event`
`server/src/viva/live/replayEvent.ts` — An event that late listeners still receive.
**Use instead of:** buffering events by hand.
**Added by:** spec 94.

### `viva-can-reuse`
`server/src/viva/live/speculativeJudge.ts` — `canReuse` says whether an early reply still fits the final answer.
**Use instead of:** comparing transcripts as plain text.
**Added by:** spec 94.

## 95 Hands-free listening in the live session

### `viva-hands-free-session`
`server/src/viva/live/session.ts` — Connects transcription, end of answer, reply and voice. New words before the examiner's first sound join the same answer.
**Use instead of:** a second turn loop.
**Added by:** spec 95.

### `viva-session-harness`
`server/tests/vivaSessionHarness.ts` — Fake clock, transcription, voice and replies around the real session.
**Use instead of:** building session fakes in each test.
**Added by:** spec 95.

## 96 Conversational replies in the live session

### `viva-prepared-questions`
`server/src/viva/live/preparedQuestions.ts` — Chooses a recorded opener, easier question or follow-up that has audio and was not asked yet.
**Use instead of:** looking up clip keys in the session.
**Added by:** spec 96.

## 97 Live screen without the Done button

### `viva-mic-open`
`client/src/lib/vivaSessionReducer.ts` — `vivaSessionFlags(state).micOpen` is true from the student's turn until the examiner's first sound.
**Use instead of:** deciding in a component when to send audio.
**Added by:** spec 97.

### `viva-live-guidance`
`client/src/lib/liveViewModel.ts` — `liveGuidance` gives the words under the speaker, the two controls and the time cue.
**Use instead of:** status text in the page.
**Added by:** spec 97.

## 98 Conversation quality test and live tuning

### `viva-conversation-eval`
`server/scripts/conversationEval.ts` — Runs eight scripted students through the real session and real recordings through the real speech services, checks both and writes the report.
**Use instead of:** judging a prompt change by reading a few replies.
**Added by:** spec 98.

## 99 Conversational interview acceptance

### `viva-hands-free-browser-tests`
`client/e2e/hands-free-interview.spec.ts` — Browser flows for speaking without a button, continuing after a pause, slow replies, extra time and the examiner-problem notice.
**Use instead of:** a second mocked socket.
**Added by:** spec 99.

## 101 Tokens, font and component styles

### `viva-css`
`client/src/styles/viva.css` — the colour, type and spacing tokens and every component class.
**Use instead of:** new colours, font sizes or one-off CSS files.
**Added by:** spec 101.

## 102 Course summaries for the teacher (server)

### `course-summary`
`server/src/viva/results/courseSummary.ts` — medians, quartiles, marks per student and daily counts for a teacher's own courses.
**Use instead of:** adding up marks in a controller.
**Added by:** spec 102.

## 103 Course routes and client contract

### `course-api`
`client/src/api/course.ts` — the teacher's course requests; `client/src/api/account.ts` has the shared account, course and interview queries.
**Use instead of:** a second `useQuery` for the same data.
**Added by:** spec 103.

## 104 Charts and shared parts

### `viva-charts`
`client/src/components/viva/charts/` — bars, histogram, trend, quartile strip and the shared tooltip (`tipProps`).
**Use instead of:** a chart library or a second tooltip.
**Added by:** spec 104.

### `viva-ui`
`client/src/components/viva/ui/` — buttons, tabs, menus, notices, dialogs and empty states.
**Use instead of:** the old `components/product` parts.
**Added by:** spec 104.

## 105 Course sidebar and phone header

### `app-shell`
`client/src/layouts/AppShell.tsx` — the sidebar, the phone header and which course is open.
**Use instead of:** navigation inside a page.
**Added by:** spec 105.

## 106 All courses

### `courses-model`
`client/src/lib/coursesModel.ts` — totals across courses and the order of what needs the teacher.
**Use instead of:** sorting tasks in the page.
**Added by:** spec 106.

## 107 Course overview

### `course-model`
`client/src/lib/courseModel.ts` — students to help, hardest topics and where each action leads.
**Use instead of:** working these out in the page.
**Added by:** spec 107.

## 108 Assignments page

### `assignments-model`
`client/src/lib/assignmentsModel.ts` — the filters, search and state words of the assignments list.
**Use instead of:** a second list of state words.
**Added by:** spec 108.

## 109 Students page with marks

### `students-model`
`client/src/lib/studentsModel.ts` — averages, trends, filters and the marks CSV.
**Use instead of:** building CSV text by hand.
**Added by:** spec 109.

## 110 Results of one assignment

### `class-view-model`
`client/src/lib/classViewModel.ts` — the words, filters and actions of one assignment's results.
**Use instead of:** status text in the page.
**Added by:** spec 110.

## 111 Student report and full transcript

### `transcript`
`client/src/components/viva/Transcript.tsx` — the searchable transcript section; its logic is in `client/src/lib/transcriptModel.ts`.
**Use instead of:** a dialog or link to a transcript.
**Added by:** spec 111.

### `spoken-text`
`client/src/components/viva/SpokenText.tsx` — text that may mix English and Urdu.
**Use instead of:** `bdi` or an own `dir`, which break the word order.
**Added by:** spec 111.

## 112 New assignment, preparation and topics

### `new-assignment-model`
`client/src/lib/newAssignmentModel.ts` — the form checks, the student preview text and the preparation messages.
**Use instead of:** error text in the page.
**Added by:** spec 112.

## 113 Student home

### `student-home-model`
`client/src/lib/studentHomeModel.ts` — the next interview, progress steps, filters and row text.
**Use instead of:** state words in the page.
**Added by:** spec 113.

## 114 Student course page

### `student-course`
`client/src/pages/student/StudentCourse.tsx` — one course for a student.
**Use instead of:** filtering the home page by course.
**Added by:** spec 114.

## 115 Get ready page

### `get-ready`
`client/src/pages/student/GetReady.tsx` — the sound check before an interview.
**Use instead of:** asking for the microphone on another page.
**Added by:** spec 115.

## 116 Live interview

### `live-screen`
`client/src/pages/student/LiveInterview.tsx` — the two halves and who has the floor; `LiveInterviewScreen` draws it from voice state alone.
**Use instead of:** a second live layout.
**Added by:** spec 116.

## 117 Sign in, joining and new course

### `auth-layout`
`client/src/layouts/AuthLayout.tsx` — the frame of sign in, sign up and joining.
**Use instead of:** a page-specific frame.
**Added by:** spec 117.

## 118 Round 5 browser flows

### `viva-e2e-screens`
`client/e2e/fixtures/screens.ts` — opens any screen of the app with sample data; used by the screenshot, accessibility and layout tests.
**Use instead of:** setting up a page by hand in a new test.
**Added by:** spec 118.

### `viva-loading`
`client/src/components/viva/ui/Skeleton.tsx` — `PageSkeleton` draws the outline of the page at the current address (chosen in `client/src/lib/loadingModel.ts`); `AppSkeleton`, `CoursesSkeleton`, `Opening` and `Bone` cover the rest.
**Use instead of:** a spinner or "Loading…" text for a page.
**Added by:** 2026-12-15, no spec.

### `viva-readable-answer`
`server/src/viva/live/hindiScript.ts` — `toReadableText` writes Hindi script as Roman Urdu; `toReadableAnswer` also moves marked parts. English words are listed in `hindiEnglishWords.ts`.
**Use instead of:** an AI call to rewrite a transcript.
**Added by:** 2026-12-15, no spec.
