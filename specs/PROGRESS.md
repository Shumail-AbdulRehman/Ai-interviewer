# Viva redesign — progress tracker

The single source of truth for "where are we". Under Orchestro the **lead** writes the `Status` and `Notes` cells when
it merges a spec's PR; coders do not edit this table. Under `spec-run` the session updates it in the same pass as the
spec file.

| # | Spec | Status | Depends on | Model | Issue | Notes |
|---|------|--------|------------|-------|-------|-------|
| 00 | [Viva redesign decisions](./00-viva-redesign-decisions.md) | Done | — | Heavy | — | Decision recorded |
| 01 | [Live latency spike](./01-latency-spike.md) | Done | 00 | Standard | — | Benchmark verified offline. Live measurements deferred. |
| 02 | [Viva data model and migration](./02-viva-data-model.md) | Done | 00 | Heavy | — | Additive migration verified offline. PostgreSQL checks deferred. |
| 03 | [Viva contracts, scoring and quote checks](./03-viva-contracts-and-scoring.md) | Done | 00 | Heavy | — | Contracts, scoring and quote checks verified with 124 server unit tests. |
| 04 | [Client design tokens and fonts](./04-client-design-tokens.md) | Done | 00 | Heavy | — | v3 tokens and fonts verified with 17 client unit tests and a browser smoke check. |
| 05 | [STT semantic turn detection](./05-stt-turn-prediction.md) | Done | 00 | Standard | — | Turn prediction and VAD fallback verified offline. |
| 06 | [TTS provider (ElevenLabs Flash v2.5)](./06-tts-provider.md) | Done | 00 | Standard | — | HTTP synthesis and streaming verified offline. Live playback deferred. |
| 07 | [Client API layer and DTO types](./07-client-viva-api.md) | Done | 00 | Standard | — | 14 typed endpoints and keys verified with 21 client unit tests. |
| 08 | [Topic guide generator](./08-topic-guide-generator.md) | Done | 03 | Heavy | — | Validated PDF guide generation verified offline. Live OpenAI run deferred. |
| 09 | [Slot scheduler](./09-slot-scheduler.md) | Done | 02 | Standard | — | Slot planning and idempotent grant creation verified with 11 focused tests. |
| 10 | [Interview policy (pure)](./10-interview-policy.md) | Done | 03 | Heavy | — | Topic limits, close rules and fallbacks verified with 25 focused tests. |
| 11 | [Live judge (streamed, speculative)](./11-live-judge.md) | Done | 03 | Heavy | — | Streaming, deadlines, and speculative reuse verified with 24 focused tests. |
| 12 | [Marking service](./12-marking-service.md) | Done | 02, 03 | Heavy | — | Quote repair, server scoring, and generation guards verified with 16 focused tests. |
| 13 | [Client app shell and shared components](./13-client-shell-and-components.md) | Done | 04 | Standard | — | Responsive shell and 15 shared components verified with 28 client unit tests. |
| 14 | [Prepared audio store](./14-prepared-audio-store.md) | Done | 02, 06 | Standard | — | Idempotent preparation and cached loading verified with 11 focused tests. |
| 15 | [Assignment create and prepare API](./15-assignment-create-api.md) | Done | 03, 09 | Standard | — | Draft creation, PDF replacement, and preparation trigger verified with 13 focused tests. |
| 16 | [Teacher read API: home, class view, topics](./16-teacher-read-api.md) | Done | 02, 03 | Standard | — | Home, class, and topics reads verified with 11 focused tests. |
| 17 | [Student slot and join API](./17-student-slot-api.md) | Done | 03, 09 | Standard | — | Student slot states and join tickets verified with 12 focused tests. |
| 18 | [Report, score override, review, new slot API](./18-report-api.md) | Done | 03, 09 | Standard | — | Report and teacher actions verified with 12 focused tests. |
| 19 | [Prepare-assignment job](./19-prepare-assignment-job.md) | Done | 08, 14, 15 | Standard | — | Resumable preparation and publication verified with 11 focused tests. |
| 20 | [Voice output pipeline](./20-voice-output.md) | Done | 14 | Standard | — | Ordered clips, streaming, and playback acknowledgements verified with 10 focused tests. |
| 21 | [Mark-attempt job and attempt completion](./21-mark-attempt-job.md) | Done | 12 | Standard | — | Completion, retries, dispatch, and recovery verified with 13 focused tests. |
| 22 | [Live interview socket session](./22-live-socket-session.md) | Done | 01, 05, 10, 11, 20, 21 | Heavy | — | Socket flow and resume verified with 15 focused tests. Live latency deferred. |
| 23 | [Backend wiring and old engine removal](./23-backend-wiring-and-cleanup.md) | Done | 16, 17, 18, 19, 22 | Standard | — | Viva routers and worker wired, old engine removed, 283 server tests passed. PostgreSQL deferred. |
| 24 | [Live voice hook (client)](./24-live-voice-hook.md) | Done | 07 | Heavy | — | Session state and ordered MP3 playback verified with 12 focused tests. |
| 25 | [Teacher home page](./25-teacher-home-page.md) | Done | 07, 13 | Standard | — | Attention actions and responsive assignment progress verified with 8 focused tests. |
| 26 | [New assignment and preparing page](./26-new-assignment-page.md) | Done | 07, 13 | Standard | — | Assignment form and preparation progress verified with 7 focused tests. |
| 27 | [Assignment class view page](./27-class-view-page.md) | Done | 07, 13 | Standard | — | Class results and gradebook verified with 7 focused tests. |
| 28 | [Student report page](./28-student-report-page.md) | Done | 07, 13 | Standard | — | Teacher report and score override implemented with 8 focused model tests. |
| 29 | [Topics page (what the AI checks)](./29-topics-page.md) | Done | 07, 13 | Light | — | Read-only topic guide and PDF citations verified with 5 focused tests. |
| 30 | [Student "My interviews" page](./30-my-interview-page.md) | Done | 07, 13 | Standard | — | Student slot, countdown, join action, and history verified with 8 focused model tests. |
| 31 | [Student live interview page](./31-live-interview-page.md) | Done | 13, 24 | Standard | — | Audio setup and live interview states verified with 5 focused model tests. |
| 32 | [Client routing and old page removal](./32-client-routing-and-cleanup.md) | Done | 25, 26, 27, 28, 29, 30, 31 | Standard | — | Eight lazy routes and legacy redirects wired. All 90 client tests passed. |
| 33 | [End-to-end suite](./33-e2e-suite.md) | Done | 01-32 | Heavy | — | Validator passes. 35 browser checks passed, with two fixmes tracked in specs 35 and 36. |
| 34 | [Verification pass](./34-verification-pass.md) | Done | 00-33 | Heavy | — | Offline verification passed. PostgreSQL and live latency deferred. Colour violations tracked in spec 39. |
| 35 | [Live topic progress](./35-live-topic-progress.md) | Done | 22, 24, 31, 33 | Standard | — | Same-socket topic updates verified with session and reducer tests. |
| 36 | [Viva title typography](./36-viva-title-typography.md) | Done | 04, 13, 33 | Light | — | Six baselines refreshed. The 26 px heading regression and all client verification commands pass. |
| 37 | [Resume after slot close](./37-resume-after-slot-close.md) | Done | 33 | Standard | — | RESUME tickets and Rejoin honor both attempt deadlines after slot close. |
| 38 | [Mark abandoned attempts recovered during reservation](./38-abandoned-attempt-marking.md) | Done | 23 | Standard | — | Reservation and sweep recovery queue marking once and repair stranded Viva attempts. |
| 39 | [Workspace colour tokens](./39-workspace-colour-tokens.md) | Done | 33 | Light | — | Workspace token checks, all 97 client unit tests, and the spec validator passed. |
| 40 | [Measure perceived silence at the browser](./40-perceived-silence-timing.md) | Done | 22, 24 | Standard | — | Browser onset timing and both unit suites passed. Real interview measurements deferred. |
| 41 | [Enforce neutral examiner speech](./41-examiner-neutrality.md) | Done | 08, 22 | Heavy | — | Opener repair and guarded live streaming verified with 45 focused server tests. |
| 42 | [Report each verified wrong answer](./42-wrong-answer-report-evidence.md) | Done | 33 | Standard | — | Per-answer evidence, exposing probes and self-corrections verified in both unit suites. |
| 43 | [Review dependency audit findings](./43-dependency-audit.md) | Done | 33 | Standard | — | Both clean installs report zero findings in complete and production-tree audits. |
| 44 | [Verify the legacy CV entry points](./44-legacy-cv-entry-points.md) | Done | 23, 32 | Standard | — | Verified both flag settings and documented the server interface and missing workspace launch. |
| 45 | [Humanised examiner decisions](./45-humanised-examiner-decisions.md) | Done | 22, 33 | Heavy | — | Decisions recorded. |
| 46 | [Student turn intent contract](./46-turn-intent-contract.md) | Done | 45 | Standard | — | Eight intents, multilingual matcher, and socket control contract verified. |
| 47 | [Urdu-capable TTS model and voice settings](./47-tts-model-and-voice-settings.md) | Done | 45 | Standard | — | Urdu dialogue streaming and profile-specific prepared audio verified offline. |
| 48 | [Voice audition for the examiner](./48-voice-audition.md) | Done | 47 | Light | — | Audition verified offline. Live clips and listening choice deferred. |
| 49 | [Natural openers and prepared easier questions](./49-easier-questions-and-openers.md) | Done | 46, 47 | Standard | — | Bilingual clip caching verified. Live PDF review deferred. |
| 50 | [Intent-aware interview policy](./50-intent-aware-policy.md) | Done | 46 | Heavy | — | Pure intent actions, language selection, and turn limits verified. |
| 51 | [Judge prompt v3: self-contained, intent-aware, mirrored language](./51-judge-prompt-v3.md) | Done | 46 | Heavy | — | Verified judge context, neutral acknowledgements, and language-aware stream validation. |
| 52 | [Spoken phrase set and voice output](./52-spoken-phrases-and-voice-output.md) | Done | 46, 47 | Standard | — | Bilingual phrases and question-audio recovery verified; session wiring is spec 53. |
| 53 | [Session wiring for intents, transitions and the grace window](./53-session-intent-wiring.md) | Done | 49, 50, 51, 52 | Heavy | — | Verified live intent actions, speech merging, English default, and marking exclusions. |
| 54 | [Client turn-taking and control messages](./54-client-turn-taking.md) | Done | 46 | Standard | — | Short-answer capture, grace-window forwarding, and hook controls verified. |
| 55 | [Live interview controls and captions](./55-live-interview-controls-ui.md) | Done | 53, 54 | Standard | — | Question controls, action captions, and clock-based cue verified. Both Live visual baselines pass. |
| 56 | [Scripted interview scenario evaluation](./56-interview-scenario-eval.md) | Done | 50, 51 | Heavy | — | Verified 62 scripted exchanges offline. Real-model evaluation deferred. |
| 57 | [Interview length fits the assignment](./57-content-sized-interview-length.md) | Done | 49, 50, 53 | Heavy | — | Verified guide-based deadlines, early closing, and student duration estimates. |
| 58 | [Humanised interview acceptance pass](./58-humanised-interview-acceptance.md) | Done | 48, 55, 56, 57 | Heavy | — | Offline checks passed. Browser findings and deferred live checks are in the acceptance report. |
| 59 | [Round-4 redesign and open-window interview decisions](./59-redesign-and-open-window-decisions.md) | Done | 58 | Heavy | — | Decisions recorded. |
| 60 | [Open-window access grants](./60-open-window-grants.md) | Done | 59 | Heavy | — | Deadline grants and late enrollment verified. Server and client unit suites pass. |
| 61 | [Teacher-chosen retakes](./61-retake-api.md) | Done | 60 | Heavy | — | Verified bulk retake grants, deadline renewal, and audit logging. |
| 62 | [Teacher views for open windows and retakes](./62-teacher-read-models-open-window.md) | Done | 61 | Heavy | — | Verified deadline results, latest ready marks, and earlier interview history through the report route. |
| 63 | [Student window states and joining any time](./63-student-window-and-join.md) | Done | 62 | Heavy | — | Verified student window cards, ticket issuance and socket activation for original, retake and legacy grants. |
| 64 | [Client contract for deadlines and retakes](./64-client-contract-open-window.md) | Done | 60, 61, 62, 63 | Standard | — | Deadline and retake requests verified. Browser gate passes with snapshot refresh. |
| 65 | [Round-4 tokens, fonts and motion utilities](./65-tokens-fonts-and-motion.md) | Done | 59 | Heavy | — | Round-4 tokens verified and the existing 26px heading regression passes. |
| 66 | [Round-4 UI primitives](./66-ui-primitives-round4.md) | Done | 65 | Heavy | — | Shared round-4 primitives verified with nine render tests and 124 client unit tests. |
| 67 | [App shell and sidebar](./67-app-shell-round4.md) | Done | 64, 66 | Standard | — | Grouped navigation verified and the duplicate creation link label fixed. |
| 68 | [Teacher home](./68-teacher-home-round4.md) | Done | 64, 66 | Standard | — | Home checks pass. Applying the Not taken filter on arrival is tracked in spec 70. |
| 69 | [New assignment and preparing](./69-new-assignment-round4.md) | Done | 64, 66 | Standard | — | Deadline form, preparation checklist and PDF recovery verified. |
| 70 | [Class results and retakes](./70-class-results-and-retakes.md) | Done | 64, 66 | Heavy | — | Verified class summaries, bulk retakes and the Not taken link from Home. |
| 71 | [Student report](./71-student-report-round4.md) | Done | 64, 66 | Standard | — | Verified report evidence, mark editing, and earlier interview links. |
| 72 | [Topics page](./72-topics-round4.md) | Done | 66 | Standard | — | Round-4 guide verified with four new render tests and the mocked Topics browser flow. |
| 73 | [Student: my interview](./73-my-interview-round4.md) | Done | 64, 66 | Standard | — | Verified all six window states, countdown thresholds, and the student setup handoff. |
| 74 | [Live interview screen](./74-live-interview-round4.md) | Done | 66 | Standard | — | Round-4 live stage, turn indicators, and responsive controls verified. |
| 75 | [Sign-in, onboarding and classroom pages](./75-other-pages-round4.md) | Done | 66, 67 | Standard | — | Round-4 account and classroom screens verified with 13 focused tests. |
| 76 | [Browser flows and visual baselines for round 4](./76-round4-browser-flows-and-baselines.md) | Done | 67, 68, 69, 70, 71, 72, 73, 74, 75 | Heavy | — | Deadline and retake flows verified. See the Log for the 16 baseline reviews. |
| 77 | [Round-4 acceptance pass](./77-round4-acceptance-pass.md) | Blocked | 76 | Heavy | — | Clean gates pass. The source sweep found slot-only live error copy and retired color aliases. |
| 83 | [Conversational interview decisions](./83-conversational-interview-decisions.md) | Done | 76 | Heavy | — | Decisions recorded. |
| 84 | [Live speech and judge probe](./84-live-speech-and-judge-probe.md) | Blocked | 83 | Standard | — | Needs the user's recordings. |
| 85 | [Conversation contracts and settings](./85-conversation-contracts-and-settings.md) | Done | 83 | Heavy | — | Finished 2026-12-14. |
| 86 | [Prepared follow-up for every understanding point](./86-prepared-point-follow-ups.md) | Done | 83 | Standard | — | Finished 2026-12-14. |
| 87 | [Answers transcribed in Hindi script](./87-hindi-script-answers.md) | Done | 83 | Standard | — | Finished 2026-12-14. |
| 88 | [Automatic end-of-answer decision](./88-automatic-end-of-answer.md) | Done | 84, 85, 87 | Heavy | — | Finished 2026-12-14. |
| 89 | [One transcription connection per interview](./89-interview-long-transcription.md) | Done | 84, 85 | Heavy | — | Finished 2026-12-14. |
| 90 | [Understanding coverage tracker](./90-understanding-coverage-tracker.md) | Done | 85 | Heavy | — | Finished 2026-12-14. |
| 91 | [Conversational examiner prompt and wording checks](./91-conversational-examiner-prompt.md) | Done | 85 | Heavy | — | Finished 2026-12-14. |
| 92 | [Fair marking of points never asked](./92-fair-marking-of-unasked-points.md) | Done | 85 | Standard | — | Finished 2026-12-14. |
| 93 | [Dig-deeper policy and interview length](./93-dig-deeper-policy.md) | Done | 90 | Heavy | — | Finished 2026-12-14. |
| 94 | [Examiner reply stream](./94-examiner-reply-stream.md) | Done | 91 | Heavy | — | Finished 2026-12-14. |
| 95 | [Hands-free listening in the live session](./95-hands-free-listening.md) | Done | 88, 89 | Heavy | — | Finished 2026-12-14. |
| 96 | [Conversational replies in the live session](./96-conversational-replies.md) | Done | 86, 93, 94, 95 | Heavy | — | Finished 2026-12-14. |
| 97 | [Live screen without the Done button](./97-live-screen-without-done-button.md) | Done | 95 | Standard | — | Finished 2026-12-14. |
| 98 | [Conversation quality test and live tuning](./98-conversation-quality-and-live-tuning.md) | Blocked | 96 | Heavy | — | Conversation target met; reply time and real recordings open. |
| 99 | [Conversational interview acceptance](./99-conversational-interview-acceptance.md) | Blocked | 92, 97, 98 | Heavy | — | Needs the real interview and recordings. |
| 100 | [Round 5 design decisions](./100-round5-design-decisions.md) | Done | 99 | Heavy | — | Approved by the user 2026-12-15. |
| 101 | [Tokens, font and component styles](./101-tokens-and-font-round5.md) | Done | 100 | Heavy | — | Built by Claude 2026-12-15. |
| 102 | [Course summaries for the teacher (server)](./102-teacher-course-read-models.md) | Done | 100 | Heavy | — | Built by Claude 2026-12-15. |
| 103 | [Course routes and client contract](./103-course-routes-and-client-contract.md) | Done | 102 | Standard | — | Built by Claude 2026-12-15. |
| 104 | [Charts and shared parts](./104-charts-and-shared-parts.md) | Done | 101 | Standard | — | Built by Claude 2026-12-15. |
| 105 | [Course sidebar and phone header](./105-course-sidebar.md) | Done | 103, 104 | Heavy | — | Built by Claude 2026-12-15. |
| 106 | [All courses](./106-all-courses-page.md) | Done | 103, 104 | Standard | — | Built by Claude 2026-12-15. |
| 107 | [Course overview](./107-course-overview-page.md) | Done | 103, 104 | Standard | — | Built by Claude 2026-12-15. |
| 108 | [Assignments page](./108-assignments-page.md) | Done | 103, 104 | Standard | — | Built by Claude 2026-12-15. |
| 109 | [Students page with marks](./109-students-page.md) | Done | 103, 104 | Standard | — | Built by Claude 2026-12-15. |
| 110 | [Results of one assignment](./110-results-page-round5.md) | Done | 104 | Heavy | — | Built by Claude 2026-12-15. |
| 111 | [Student report and full transcript](./111-student-report-round5.md) | Done | 104 | Heavy | — | Built by Claude 2026-12-15. |
| 112 | [New assignment, preparation and topics](./112-create-flow-round5.md) | Done | 104 | Standard | — | Built by Claude 2026-12-15. |
| 113 | [Student home](./113-student-home-round5.md) | Done | 103, 104 | Heavy | — | Built by Claude 2026-12-15. |
| 114 | [Student course page](./114-student-course-page.md) | Done | 113 | Standard | — | Built by Claude 2026-12-15. |
| 115 | [Get ready page](./115-get-ready-page.md) | Done | 103, 104 | Heavy | — | Built by Claude 2026-12-15. |
| 116 | [Live interview](./116-live-interview-round5.md) | Done | 115 | Heavy | — | Built by Claude 2026-12-15. |
| 117 | [Sign in, joining and new course](./117-entry-pages-round5.md) | Done | 105 | Standard | — | Built by Claude 2026-12-15. |
| 118 | [Round 5 browser flows](./118-round5-browser-flows.md) | Done | 100-117 | Heavy | — | Built by Claude 2026-12-15. |
| 119 | [Round 5 verification pass](./119-round5-verification-pass.md) | Done | 100-118 | Heavy | — | Built by Claude 2026-12-15. |
| 120 | [Interview recording decisions](./120-interview-recording-decisions.md) | Done | 119 | Heavy | — | Decision record, 2026-12-17. |
| 121 | [Recording table and settings](./121-recording-data-and-settings.md) | Done | 120 | Heavy | — | Built by Claude 2026-12-17. |
| 122 | [Interview recorder](./122-interview-recorder.md) | Done | 120 | Heavy | — | Built by Claude 2026-12-17. |
| 123 | [Record live interviews](./123-record-live-interviews.md) | Done | 121, 122 | Heavy | — | Built by Claude 2026-12-17. |
| 124 | [Recording API and automatic deletion](./124-recording-api-and-cleanup.md) | Done | 121 | Heavy | — | Built by Claude 2026-12-17. |
| 125 | [Listen in the student report](./125-listen-in-the-report.md) | Done | 124 | Heavy | — | Built by Claude 2026-12-17. |
| 126 | [Tell students they are recorded](./126-tell-students-about-recording.md) | Done | 121 | Standard | — | Built by Claude 2026-12-17. |
| 127 | [Local trial database](./127-local-trial-database.md) | Done | 121 | Standard | — | Built by Claude 2026-12-17. |
| 128 | [Recording browser flows](./128-recording-browser-flows.md) | Done | 120-127 | Heavy | — | Built by Claude 2026-12-17. |
| 129 | [Recording verification pass](./129-recording-verification-pass.md) | Done | 120-128 | Heavy | — | Built by Claude 2026-12-17. |
| 130 | [Decisions for continuing after a lost connection](./130-rejoin-decisions.md) | Done | 129 | Heavy | — | Decision record, 2026-12-17. |
| 131 | [Offline rules and data](./131-offline-rules-and-data.md) | Done | 130 | Heavy | — | Built by Claude 2026-12-17. |
| 132 | [Room for students who return together](./132-room-for-returning-students.md) | Done | 130 | Standard | — | Built by Claude 2026-12-17. |
| 133 | [Save each disconnection](./133-save-each-disconnection.md) | Done | 131 | Heavy | — | Built by Claude 2026-12-17. |
| 134 | [End and mark at the limit](./134-end-and-mark-at-the-limit.md) | Done | 131 | Heavy | — | Built by Claude 2026-12-17. |
| 135 | [Disconnections in the server's answers](./135-disconnections-in-the-answers.md) | Done | 131 | Standard | — | Built by Claude 2026-12-17. |
| 136 | [The browser reconnects by itself](./136-browser-reconnects-by-itself.md) | Done | 131 | Heavy | — | Built by Claude 2026-12-17. |
| 137 | [Stop the interview clock while offline](./137-stop-the-interview-clock.md) | Done | 133 | Heavy | — | Built by Claude 2026-12-17. |
| 138 | [What the student sees](./138-what-the-student-sees.md) | Done | 135, 136 | Standard | — | Built by Claude 2026-12-17. |
| 139 | [What the teacher sees](./139-what-the-teacher-sees.md) | Done | 134, 135 | Standard | — | Built by Claude 2026-12-17. |
| 140 | [Rejoin browser flows](./140-rejoin-browser-flows.md) | Done | 130-139 | Heavy | — | Built by Claude 2026-12-17. |
| 141 | [Rejoin verification pass](./141-rejoin-verification-pass.md) | Done | 130-140 | Heavy | — | Built by Claude 2026-12-17. |
| 142 | [Decisions for a more conversational examiner](./142-conversation-style-decisions.md) | Done | 141 | Heavy | — | Decision record, 2026-12-17. |
| 143 | [Contracts and settings for the new style](./143-conversation-contracts.md) | Done | 142 | Standard | — | 2026-12-17. |
| 144 | [Check for one short question](./144-one-question-check.md) | Done | 142 | Standard | — | 2026-12-17. |
| 145 | [Different questions for each student](./145-question-variety.md) | Done | 142 | Standard | — | 2026-12-17. |
| 146 | [Recognise by meaning that a student did not understand](./146-not-understood-phrases.md) | Done | 142 | Standard | — | 2026-12-17. |
| 147 | [The same question in easier words](./147-simplify-question.md) | Done | 143, 144, 145 | Heavy | — | 2026-12-17. |
| 148 | [The examiner talks more naturally](./148-examiner-talks-naturally.md) | Done | 144, 145 | Heavy | — | 2026-12-17. |
| 149 | [Easier prepared questions, and more of them](./149-easier-and-more-questions.md) | Done | 144 | Standard | — | 2026-12-17. |
| 150 | [Three steps before moving on](./150-three-steps-policy.md) | Done | 143 | Heavy | — | 2026-12-17. |
| 151 | [Up to 15 minutes when it is needed](./151-up-to-fifteen-minutes.md) | Done | 150 | Heavy | — | 2026-12-17. |
| 152 | [Slower voice and moving end time in the browser](./152-browser-slower-voice.md) | Done | 143 | Standard | — | 2026-12-17. |
| 153 | [Friendly short lines](./153-friendly-lines.md) | Done | 142 | Standard | — | 2026-12-17. |
| 154 | [Use it all in the live interview](./154-use-it-in-the-interview.md) | Done | 146, 147, 148, 151, 153 | Heavy | — | 2026-12-17. |
| 155 | [Browser flows for the new style](./155-conversation-browser-flows.md) | Done | 142-154 | Heavy | — | 2026-12-17. |
| 156 | [Verification pass for the new style](./156-conversation-verification-pass.md) | Done | 142-155 | Heavy | — | 2026-12-17. |

`Notes` is a one-line pointer, not a summary; the detail lives in each spec's own Log.

## Status legend

Not started · In progress · Blocked · Done

## Log

- **2026-12-10** — Spec set written by the planning session after design v3 approval: 35 specs (00 decision, 01–32
  implementation, 33 e2e, 34 verification), 8 waves. Spec 00 marked Done (decision record).
- **2026-12-10** — Spec 01 marked Done after 89 server unit tests, typecheck and build passed. Live provider measurements deferred.
- **2026-12-10** — Spec 02 marked Done after 92 server unit tests, typecheck and build passed. PostgreSQL checks deferred.
- **2026-12-11** — Spec 03 marked Done after 124 server unit tests, typecheck and build passed.
- **2026-12-11** — Spec 04 marked Done after 17 client unit tests, typecheck, lint, build and the sign-in browser smoke check passed.
- **2026-12-11** — Spec 05 marked Done after 9 STT unit tests, all 128 server unit tests, typecheck and build passed.
- **2026-12-11** — Spec 06 marked Done after 9 TTS unit tests, all 137 server unit tests, typecheck and build passed. Live playback deferred.
- **2026-12-11** — Spec 07 marked Done after 4 focused tests, all 21 client unit tests, typecheck, lint and build passed.
- **2026-12-11** — Spec 08 marked Done after 12 focused tests, all 149 server unit tests, typecheck and build passed. Live OpenAI run deferred.
- **2026-12-11** — Spec 09 marked Done after 11 focused tests, all 160 server unit tests, typecheck and build passed.
- **2026-12-11** — Spec 10 marked Done after 25 focused tests, all 185 server unit tests, typecheck and build passed.
- **2026-12-11** — Spec 11 marked Done after 24 focused tests, all 209 server unit tests, typecheck and build passed.
- **2026-12-11** — Spec 12 marked Done after 16 focused tests, all 225 server unit tests, typecheck and build passed.
- **2026-12-11** — Spec 13 marked Done after 7 focused tests, all 28 client unit tests, typecheck, lint and build passed.
- **2026-12-11** — Spec 14 marked Done after 11 focused tests, all 236 server unit tests, typecheck and build passed.
- **2026-12-11** — Spec 15 marked Done after 13 focused tests, all 249 server unit tests, typecheck and build passed.
- **2026-12-11** — Spec 16 marked Done after 11 focused tests, all 260 server unit tests, typecheck and build passed.
- **2026-12-11** — Spec 17 marked Done after 12 focused tests, all 272 server unit tests, typecheck and build passed.
- **2026-12-11** — Spec 18 marked Done after 12 focused tests, all 284 server unit tests, typecheck and build passed.
- **2026-12-11** — Spec 19 marked Done after 11 focused tests, all 295 server unit tests, typecheck and build passed.
- **2026-12-11** — Spec 20 marked Done after 10 focused tests, all 305 server unit tests, typecheck and build passed.
- **2026-12-11** — Spec 21 marked Done after 13 focused tests, all 318 server unit tests, typecheck and build passed.
- **2026-12-11** — Spec 22 marked Done after 15 focused tests, all 333 server unit tests, typecheck and build passed. Live provider latency deferred.
- **2026-12-11** — Spec 23 marked Done after 4 focused tests, all 283 server unit tests, typecheck and build passed. PostgreSQL integration deferred.
- **2026-12-11** — Spec 24 marked Done after 12 focused tests, all 40 client unit tests, typecheck, lint and build passed.
- **2026-12-11** — Spec 25 marked Done after 8 focused tests, all 48 client unit tests, typecheck, lint and build passed.
- **2026-12-11** — Spec 26 marked Done after 7 focused tests, all 55 client unit tests, typecheck, lint and build passed.
- **2026-12-11** — Spec 27 marked Done after 7 focused tests, all 62 client unit tests, typecheck, lint and build passed.
- **2026-12-11** — Spec 28 marked Done after 8 focused tests, all 70 client unit tests, typecheck, lint and build passed.
- **2026-12-11** — Spec 29 marked Done after 5 focused tests, all 75 client unit tests, typecheck, lint and build passed.
- **2026-12-11** — Spec 30 marked Done after 8 focused tests, all 83 client unit tests, typecheck, lint and build passed.
- **2026-12-11** — Spec 31 marked Done after 5 focused tests, all 88 client unit tests, typecheck, lint and build passed.
- **2026-12-11** — Spec 32 marked Done after 7 focused route tests, all 90 client unit tests, typecheck, lint and build passed.
- **2026-12-11** — Spec 33 marked Done after 35 browser checks and all 90 client unit tests passed. Typecheck, lint and build passed. Two reproduced defects are tracked in specs 35 and 36.
- **2026-12-11** — Spec 33 retry corrected the two follow-up spec documents. The validator passed with zero errors, and 35 browser checks passed with two existing fixmes.
- **2026-12-11** — Spec 34 audited the tree, consolidated 33 inventory fragments, and passed 283 server unit tests, 90 client unit tests and 35 browser checks with two tracked fixmes. PostgreSQL, live latency and token compliance keep the final gate blocked. Findings are tracked in specs 35–44.
- **2026-12-11** — Spec 34 marked Done after a clean rerun passed 283 server unit tests, 90 client unit tests and 35 browser checks with two tracked fixmes. PostgreSQL and live latency remain deferred, and spec 39 tracks the colour violations.
- **2026-12-11** — Spec 35 marked Done after 15 focused server tests, 14 focused client tests, both unit suites, typechecks, client lint and builds passed. The Log records the browser regression handoff for spec 33.
- **2026-12-11** — Spec 36 marked Done after the focused typography regression, all 93 client unit tests, typecheck, lint, and build passed.
- **2026-12-11** — Spec 36 retry passed 93 client unit tests and 36 isolated browser checks. Spec 33 owns the six stale repository baselines and the heading regression.
- **2026-12-11** — Spec 36 recheck passed all 93 client unit tests and 36 isolated browser checks. The repository e2e gate still fails the six pre-fix baselines owned by spec 33.
- **2026-12-11** — Spec 36 completed the authorized spec 33 refresh of six baselines and enabled the 26 px heading regression. Client typecheck, lint, all 93 unit tests, build, and 36 browser checks passed with one existing spec 35 skip.
- **2026-12-11** — Spec 37 verified post-slot resume and grant replacement with 16 focused server tests, 10 focused client tests, both full unit suites, typechecks, builds, and client lint.
- **2026-12-11** — Spec 38 marked Done after 21 focused tests, all 295 server unit tests, typecheck, and build passed.
- **2026-12-11** — Spec 39 marked Done after both source checks, all 97 client unit tests, typecheck, lint, and build passed.
- **2026-12-11** — Spec 39 retry corrected the stale stylesheet reference. The validator, all 97 client unit tests, typecheck, lint, and build passed.
- **2026-12-11** — Spec 40 added browser onset timing. All 297 server and 98 client unit tests, typechecks, builds, and client lint passed. Real interview measurements deferred.
- **2026-12-11** — Spec 41 marked Done after 45 focused tests, all 307 server unit tests, typecheck, and build passed.
- **2026-12-11** — Spec 42 marked Done after 6 focused server tests, 9 focused client tests, both unit suites, both typechecks and builds, and client lint passed.
- **2026-12-11** — Spec 43 marked Done after both clean installs and audit modes reported zero findings, all 308 server and 99 client unit tests passed, and both typechecks, builds, and client lint passed.
- **2026-12-11** — Spec 44 marked Done after 12 offline flag-matrix checks, the client routing check, both full unit suites, typechecks, builds, and client lint.
- **2026-12-12** — Spec 46 marked Done after 123 focused tests, all 410 server unit tests, typecheck, and build passed.
- **2026-12-12** — Spec 47 marked Done after 28 focused tests, all 414 server unit tests, typecheck, and build passed. Live playback and refresh of published clips deferred.
- **2026-12-12** — Spec 48 marked Done after 6 focused tests, all 420 server unit tests, typecheck, and build passed. Live clips and the listening choice are deferred.
- **2026-12-12** — Spec 49 verified guide generation and snapshot compatibility with 29 focused and 424 full-suite passes. The cache TODO requires the prepared audio store in scope.
- **2026-12-12** — Spec 49 marked Done after bilingual clip caching passed 42 focused tests and all 425 server unit tests, typecheck, and build. Real PDF review remains deferred.
- **2026-12-12** — Spec 50 marked Done after 44 focused policy tests, all 444 server unit tests, typecheck, and build passed.
- **2026-12-12** — Spec 51 marked Done after 38 focused tests, all 453 server unit tests, typecheck, and build passed.
- **2026-12-12** — Spec 52 marked Done after 19 focused tests, all 462 server unit tests, typecheck, and build passed.
- **2026-12-12** — Spec 53 marked Done after 51 focused tests, all 477 server unit tests, typecheck, and build passed.
- **2026-12-12** — Spec 54 marked Done after 22 focused tests, all 109 client unit tests, typecheck, lint, and build passed.
- **2026-12-12** — Spec 55 marked Done after 9 focused tests, all 113 client unit tests, typecheck, lint, and build passed.
- **2026-12-12** — Spec 55 retry fixed the Live footer during answer processing. All 10 focused and 114 client unit tests, typecheck, lint, build, and 37 browser checks passed, with one existing browser skip.
- **2026-12-12** — Spec 56 marked Done after 62 scripted exchanges, 5 focused tests, all 482 server unit tests, typecheck, and build passed. Real-model evaluation deferred.
- **2026-12-12** — Spec 57 marked Done after 107 focused tests, all 490 server and 114 client unit tests, both typechecks and builds, and client lint with zero errors.
- **2026-12-12** — Spec 58 marked Done after 490 server and 114 client unit tests, both typechecks and builds, and client lint with zero errors. Live interview and listening checks remain deferred.
- **2026-12-12** — Planner added specs 59–77: round-4 redesign (design/v3 approved, "Approve, start Codex") and open-window interviews with teacher-chosen retakes. Spec 59 recorded as Done.
- **2026-12-12** — Spec 60 marked Done after 59 focused tests, all 494 server unit tests, typecheck, and build passed.
- **2026-12-12** — Spec 60 server checks passed again. The independent client gate is blocked by two round-4 token failures scoped to spec 65.
- **2026-12-12** — Spec 60 reverified 59 focused and 494 full server unit tests, typecheck, and build. The independent client gate still fails two token checks owned by spec 65.
- **2026-12-12** — Spec 65 implemented the round-4 client theme. All 119 client unit tests, typecheck, lint, and build passed. The literal source scan remains blocked by five matches in protected legacy CV files.
- **2026-12-12** — Spec 65 marked Done after the 26px heading regression, 119 client unit tests, 37 browser checks with one existing skip, typecheck, lint, and build passed. The spec Log records the protected-file scan exception.
- **2026-12-12** — Spec 60 marked Done after 59 focused tests, 494 server unit tests, 119 client unit tests, both typechecks and builds, and client lint with zero errors cleared the previous blocker.
- **2026-12-12** — Spec 61 marked Done after 24 focused tests and all 500 server unit tests passed, along with server typecheck and build.
- **2026-12-13** — Spec 62 passed 42 focused tests, all 507 server unit tests, typecheck and build. Report history remains blocked by the out-of-scope report query.
- **2026-12-13** — Spec 62 marked Done after wiring earlier interview history into the report query. All 47 focused tests and 508 server unit tests, typecheck, and build passed.
- **2026-12-13** — Spec 63 passed 44 focused and 517 server unit tests, typecheck, and build. Live joins remain blocked by the slot requirement in the out-of-scope activation adapter.
- **2026-12-13** — Spec 63 marked Done after fixing slotless socket activation and passing 83 focused tests, all 519 server unit tests, typecheck, and build.
- **2026-12-13** — Spec 64 marked Done after both focused tests, all 115 client unit tests, typecheck, lint with zero errors, build, and 17 browser workflows passed with one existing browser skip.
- **2026-12-13** — Spec 64 reverified the client checks. The full browser gate passed 31 tests, skipped one, and failed six against the slot-era baselines owned by spec 76.
- **2026-12-13** — Spec 64 passed two focused tests, 115 client unit tests, typecheck, lint and build. The browser gate again passed 31, skipped one and failed six because the runner starts snapshot updates at spec 65.
- **2026-12-13** — Spec 64 marked Done after two focused tests, 115 client unit tests, typecheck, lint and build passed. Playwright passed 37 checks with one existing skip after refreshing six baselines in a temporary copy, and all 11 visual checks passed there with updates disabled.
- **2026-12-13** — Spec 66 marked Done after nine focused render tests, all 124 client unit tests, typecheck, lint with zero errors, and build passed.
- **2026-12-13** — Spec 67 marked Done after four focused render tests, all 128 client unit tests, typecheck, lint with zero errors, and build passed.
- **2026-12-13** — Spec 67 retry fixed the duplicate creation link label. All four focused render tests, 128 client unit tests, typecheck, lint, build, and 37 browser checks passed with one existing browser skip.
- **2026-12-13** — Spec 68 passed 10 focused and 131 full client unit tests, typecheck, lint, and build. The filtered retake destination still depends on spec 70.
- **2026-12-13** — Spec 68 retry passed 10 focused and 131 full client unit tests, typecheck, lint, and build. Class results still selected All (spec 70), and five browser checks failed on outdated Home locators (spec 76), with 32 passing and one skipped.
- **2026-12-13** — Spec 68 fixed the table at the sidebar breakpoint. All 10 focused and 131 client unit tests, typecheck, lint, and build passed. Playwright reproduced the five stale Home checks, and Class Results still ignored the retake filter.
- **2026-12-13** — Spec 68 marked Done after 10 focused tests, 131 client unit tests, typecheck, lint, build and 37 browser checks passed. The destination filter check is deferred to spec 70.
- **2026-12-13** — Spec 69 marked Done after five focused tests, 136 client unit tests, typecheck, lint, build and 37 browser checks passed.
- **2026-12-13** — Spec 70 marked Done after 12 focused tests, 148 client unit tests, typecheck, lint, build and 41 mocked browser checks passed.
- **2026-12-13** — Spec 71 marked Done after 13 focused tests, 152 client unit tests, typecheck, lint, build, and 38 mocked browser checks passed with one existing skip.
- **2026-12-13** — Spec 72 marked Done after 9 focused tests, 156 client unit tests, typecheck, lint, build, and 38 mocked browser checks passed with one existing skip.
- **2026-12-13** — Spec 73 marked Done after 19 focused tests, 165 client unit tests, typecheck, lint, build, and 38 mocked browser checks passed with one existing skip.
- **2026-12-13** — Spec 74 marked Done after 18 focused tests, 171 client unit tests, typecheck, lint, build, and 38 mocked browser checks passed with one existing skip.
- **2026-12-13** — Spec 75 marked Done after 13 focused tests, 184 client unit tests, typecheck, lint, build, and 38 mocked browser checks passed with one existing skip.
- **2026-12-13** — Spec 76 marked Done after 59 mocked browser checks with zero skips, review of all 16 baselines, 184 client unit tests, typecheck, lint and build.
- **2026-12-13** — Spec 77 passed 519 server unit tests, 184 client unit tests, 59 browser checks, both typechecks and builds, and client lint with zero errors. The source sweep remains blocked on live slot copy and retired color names.
- 2026-12-13 (planner, user-approved exception while Codex is out of usage): fixed guide question check rejecting Roman Urdu comma-list questions (server/src/viva/live/judgePrompt.ts, test in tests/vivaTopicGuide.test.ts); server suite 520/520.
- 2026-12-13 (planner, user-approved exception): guide citations now accept a heading printed on the cited page when the PDF only yields "Page N" sections (server/src/viva/guide/generateTopicGuide.ts, 2 tests); server suite 522/522. Also set CLIENT_ORIGINS in server/.env to allow the dev client on port 5174.
- 2026-12-13 (planner, user-approved exception): prepared-question check accepts kis/kin/kaunsa and wh-words after a short lead-in; after repair, topics whose questions still fail are dropped if 3+ clean topics remain (judgePrompt.ts, generateTopicGuide.ts, tests updated); server suite 524/524.
- **2026-12-14** (planner) — Diagnosed the live interview and planned specs 83–99. Spec 83 is a recorded decision. No application code changed. See `docs/research/conversational-interview-diagnosis.md`.
- **2026-12-14** (Claude, at the user's request) — Implemented specs 84–99. 85–97 are Done. 84, 98 and 99 stay Blocked on recordings of a person, one real interview and the reply time. Checked on the finished code: all 624 server unit tests, server typecheck and build, all 183 client unit tests, client typecheck, lint (0 errors, 15 existing warnings) and build, and 64 mocked browser checks passed.
- **2026-12-14** (Claude) — Spec 98: OpenAI connections stay open, the voice connects earlier, quoted lines are accepted. Third real run: 47 of 50 checks, 0 of 10 cut off, median reply 2,399 ms (target 1,500, still missed). 625 server tests pass.
- **2026-12-14** (Claude, at the user's request, no spec) — Each topic has up to 3 first questions (`openingQuestion` plus `otherOpeners`), recorded in both languages. The live session draws one per topic from a hash of the attempt ID, so a reconnect keeps it. The Topics page lists them. Guide prompt v5 names the two accepted question shapes; after a repair, a badly worded first question is replaced by another version and a bad easier question is left out, so neither fails the guide. Four real guides passed afterwards; three of four had failed before. 632 server and 184 client tests and 64 browser checks pass.
- **2026-12-15** (Claude) — The worker froze after the laptop slept, because queries waited on dead connections. `databaseTimeouts` in `config/env.ts` (10 s to connect, 30 s per query) now applies to Prisma and pg-boss in the server and worker. Reproduced with a relay that goes silent: calls hung without the limits and recovered with them.
- **2026-12-15** (planner) — Planned the round 5 redesign as specs 100–119 from the approved `design/v3`. The user asked Claude to build it, and asked for a full transcript section (spec 111).
- **2026-12-15** (Claude, at the user's request) — Built the round 5 redesign, specs 101–119. 205 client and 637 server unit tests, 126 browser tests, both typechecks and builds pass. Report: `docs/research/round5-acceptance.md`. Not yet tried with the real database or a real interview. Specs 98 and 99 stay Blocked.
- **2026-12-15** (Claude, at the user's request, no spec) — Loading states are outlines of the page that follows (`Skeleton.tsx`, `loadingModel.ts`), with no "Opening your account" box. The row menu on Students opens over the table (`Menu floating`), so the table gets no scroll bar. The teacher's report shows Hindi script as Roman Urdu with technical words in English (`toReadableAnswer`, `hindiEnglishWords.ts`); the stored words and the marking are unchanged, and nothing is sent to an AI service. The live captions use the same word list. 208 client and 640 server unit tests and 153 browser tests pass.
- **2026-12-17** (Claude, planner) — Planned specs 120–129: save interview audio and let the teacher listen. The user asked for the plan and the build in one go, on the laptop only. Codex is out of usage until 2026-12-19, so Claude builds them.
- **2026-12-17** (Claude) — Built specs 121–129. Interview audio is stored and the teacher can listen. Local only: the migration is not on the shared database, nothing is committed, pushed or deployed.
- **2026-12-17** (Claude) — Recording went live at the user's request: migration on the shared database, new server version with `VIVA_RECORD_AUDIO=true`, then the website.
- **2026-12-17** (Claude, planner) — Planned specs 130–141: a student continues after a lost connection, within limits. The user chose the limits. Nothing is built yet.
- **2026-12-17** (Claude) — Built specs 131–141 and removed the limit of 4 interviews per network. All tests and a trial on the local database pass. Not committed, not live.
- **2026-12-17** (Claude, planner) — Planned specs 142–156: a more conversational examiner. The user chose the three steps, the waiting times and no paid tests. Nothing is built yet.
- **2026-12-17** (Claude, at the user's request) — Built specs 143–156 on the laptop. Not committed and not live. Real rewording quality waits for the user's own interview.
