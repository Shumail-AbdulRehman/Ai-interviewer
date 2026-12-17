# Viva redesign — spec index

A teacher uploads an assignment PDF and picks interview days and hours; nothing else. The system extracts the topics,
gives every student an interview slot, and runs a 5 to 10 minute spoken interview that digs into each answer with
follow-up questions until it knows whether the student understands each topic. The teacher gets, per student, a score
out of 10, a verdict per topic, every wrong answer quoted with why it is wrong and the correct idea, plus class-level
topic understanding, and can change a score. **Out of scope:** email/SMS reminders, student rescheduling, any change
to the legacy CV interview product.

This folder breaks the work into small, independently workable specs (goal, exact scope, explicit non-scope, steps,
done-when checklist). They are shaped to run **in parallel under Orchestro**: every spec whose dependencies are done
can start at once. Run them sequentially with `spec-run` if you prefer; `00` is the decision everything depends on.

- **Design:** [`../design/v3/`](../design/v3/) is the approved visual source of truth (round 5, approved 2026-12-15).
- **Pipeline and judging basis:** [`../docs/planning/pipeline-design.md`](../docs/planning/pipeline-design.md).
- **Latency research:** [`../docs/research/answer-judging-latency.md`](../docs/research/answer-judging-latency.md).
- **Research and raw planning:** [`../docs/`](../docs/).

Track progress in [PROGRESS.md](./PROGRESS.md).

## Steering docs — read before any spec

| Doc | What it settles |
|---|---|
| [AGENT-GUIDE.md](./AGENT-GUIDE.md) | How to work here: read order, one spec per session, commands, verification bar |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Folder tree, layers, data model, API + socket contract, scoring rules, invariants |
| [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md) | The closed token list: colour, type, spacing, states, motion |
| [INVENTORY.md](./INVENTORY.md) | What already exists: check it, and `inventory/`, before creating anything |

## Spec list

`Wave` is the parallel round a spec runs in. Every spec proves itself with unit tests; end-to-end tests are written and
run once, in spec 33. `Model` is the tier; per-provider ids are on each spec's `**Model:**` line.

| # | Spec | Wave | Model | What it covers |
|---|---|---|---|---|
| 00 | [Viva redesign decisions](./00-viva-redesign-decisions.md) | 0 | Heavy | Product, pipeline, providers, storage, scoring, testing, design. Read first. |
| 01 | [Live latency spike](./01-latency-spike.md) | 1 | Standard | Measures turn detection, streamed judge and streaming TTS with real providers. |
| 02 | [Viva data model and migration](./02-viva-data-model.md) | 1 | Heavy | One additive migration: prepare state, slots, topic guide, prepared audio, scores. |
| 03 | [Viva contracts, scoring and quote checks](./03-viva-contracts-and-scoring.md) | 1 | Heavy | Zod contracts, deterministic score out of 10, word-for-word quote checks, fixtures. |
| 04 | [Client design tokens and fonts](./04-client-design-tokens.md) | 1 | Heavy | Approved v3 tokens and fonts in index.css and Tailwind utilities. |
| 05 | [STT semantic turn detection](./05-stt-turn-prediction.md) | 1 | Standard | scribe_v3_live with turn_prediction commits, turn probability on partials. |
| 06 | [TTS provider (ElevenLabs Flash v2.5)](./06-tts-provider.md) | 1 | Standard | ElevenLabs Flash v2.5: whole-text synthesis and text-in streaming. |
| 07 | [Client API layer and DTO types](./07-client-viva-api.md) | 1 | Standard | Typed client calls and query keys for every endpoint. |
| 08 | [Topic guide generator](./08-topic-guide-generator.md) | 2 | Heavy | PDF sections to a validated topic guide (the judging basis). |
| 09 | [Slot scheduler](./09-slot-scheduler.md) | 2 | Standard | Even slot spreading across days and hours; next free slot. |
| 10 | [Interview policy (pure)](./10-interview-policy.md) | 2 | Heavy | Pure rules: topic order, question caps, 5 to 10 minute close, fallbacks. |
| 11 | [Live judge (streamed, speculative)](./11-live-judge.md) | 2 | Heavy | One streamed call per answer: verdict + move + next question; speculative start. |
| 12 | [Marking service](./12-marking-service.md) | 2 | Heavy | After-interview marking with verified quotes; server computes the score. |
| 13 | [Client app shell and shared components](./13-client-shell-and-components.md) | 2 | Standard | Sidebar shell and shared UI components from tokens. |
| 14 | [Prepared audio store](./14-prepared-audio-store.md) | 2 | Standard | Pre-made audio for fixed phrases and topic openers; in-memory loading. |
| 15 | [Assignment create and prepare API](./15-assignment-create-api.md) | 3 | Standard | Create assignment, upload PDF, start and poll preparation. |
| 16 | [Teacher read API: home, class view, topics](./16-teacher-read-api.md) | 2 | Standard | Home attention items, class view aggregates, topics view. |
| 17 | [Student slot and join API](./17-student-slot-api.md) | 3 | Standard | Student interview cards and join inside the slot window. |
| 18 | [Report, score override, review, new slot API](./18-report-api.md) | 3 | Standard | Per-student report, score override, review resolve, new slot, marking retry. |
| 19 | [Prepare-assignment job](./19-prepare-assignment-job.md) | 4 | Standard | Background job: read PDF, build guide, make audio, schedule, publish. |
| 20 | [Voice output pipeline](./20-voice-output.md) | 3 | Standard | Ordered examiner voice: instant clips and streamed follow-ups. |
| 21 | [Mark-attempt job and attempt completion](./21-mark-attempt-job.md) | 3 | Standard | Attempt completion, marking job, abandoned sweep, no stuck evaluations. |
| 22 | [Live interview socket session](./22-live-socket-session.md) | 4 | Heavy | The live interview on /ws/interview, end to end. |
| 23 | [Backend wiring and old engine removal](./23-backend-wiring-and-cleanup.md) | 5 | Standard | Mount routers, register jobs, env vars, delete the old engine. |
| 24 | [Live voice hook (client)](./24-live-voice-hook.md) | 2 | Heavy | Client socket, mic and MP3 playback hook with a pure reducer. |
| 25 | [Teacher home page](./25-teacher-home-page.md) | 3 | Standard | Teacher home: needs-attention first, then assignments. |
| 26 | [New assignment and preparing page](./26-new-assignment-page.md) | 3 | Standard | One-form create with capacity check; preparation progress. |
| 27 | [Assignment class view page](./27-class-view-page.md) | 3 | Standard | Topics weakest first, score spread, students with topic marks. |
| 28 | [Student report page](./28-student-report-page.md) | 3 | Standard | Probe trail with highlighted wrong words; change score. |
| 29 | [Topics page (what the AI checks)](./29-topics-page.md) | 3 | Light | Read-only topics, sources and wrong ideas the AI listens for. |
| 30 | [Student "My interviews" page](./30-my-interview-page.md) | 3 | Standard | Next interview, countdown and Join; past and missed interviews. |
| 31 | [Student live interview page](./31-live-interview-page.md) | 3 | Standard | Setup check and the calm live screen with the examiner orb. |
| 32 | [Client routing and old page removal](./32-client-routing-and-cleanup.md) | 4 | Standard | Routes, redirects, removal of replaced pages and hook. |
| 33 | [End-to-end suite](./33-e2e-suite.md) | 6 | Heavy | Rebuilt Playwright suite with mocked HTTP and socket; every flow. |
| 34 | [Verification pass](./34-verification-pass.md) | 7 | Heavy | Final gate: clean build, all suites, every done-when, invariants. |
| 35 | [Live topic progress](./35-live-topic-progress.md) | 7 | Standard | Update the topic counter on the same live connection. |
| 36 | [Viva title typography](./36-viva-title-typography.md) | 7 | Light | Restore the title size in the production CSS cascade. |
| 37 | [Resume after slot close](./37-resume-after-slot-close.md) | 7 | Standard | Keep active attempts resumable after their admission window closes. |
| 38 | [Mark abandoned attempts recovered during reservation](./38-abandoned-attempt-marking.md) | 6 | Standard | Route abandoned Viva attempts through transactional marking completion. |
| 39 | [Workspace colour tokens](./39-workspace-colour-tokens.md) | 7 | Light | Use approved colour and elevation tokens in the shared workspace. |
| 40 | [Measure perceived silence at the browser](./40-perceived-silence-timing.md) | 5 | Standard | Measure from the end of speech to the browser’s first examiner audio. |
| 41 | [Enforce neutral examiner speech](./41-examiner-neutrality.md) | 5 | Heavy | Validate neutral examiner wording before display or speech. |
| 42 | [Report each verified wrong answer](./42-wrong-answer-report-evidence.md) | 7 | Standard | Show each verified wrong answer with its explanation. |
| 43 | [Review dependency audit findings](./43-dependency-audit.md) | 7 | Standard | Triage clean-install advisories and verify compatible dependency updates. |
| 44 | [Verify the legacy CV entry points](./44-legacy-cv-entry-points.md) | 6 | Standard | Verify the retained client, server route and socket entry points. |
| 45 | [Humanised examiner decisions](./45-humanised-examiner-decisions.md) | 7 | Heavy | Record the decisions that make the live viva feel like a calm human examiner, so specs 46–57 build one design. |
| 46 | [Student turn intent contract](./46-turn-intent-contract.md) | 8 | Standard | Give the live interview a shared vocabulary for what the student's turn *is*, and a fast matcher for the obvious. |
| 47 | [Urdu-capable TTS model and voice settings](./47-tts-model-and-voice-settings.md) | 8 | Standard | Make the examiner's voice able to speak Urdu naturally: switch to an Urdu-capable low-latency ElevenLabs model and. |
| 48 | [Voice audition for the examiner](./48-voice-audition.md) | 9 | Light | Let the user pick the examiner voice and Urdu script by ear, from real clips of the real interview lines. |
| 49 | [Natural openers and prepared easier questions](./49-easier-questions-and-openers.md) | 9 | Standard | Give every topic a warm, self-contained opener and a ready-made easier question, both pre-recorded, so the. |
| 50 | [Intent-aware interview policy](./50-intent-aware-policy.md) | 9 | Heavy | Decide the examiner's next action from the student's intent as well as the verdict, following spec 45 §2, as a. |
| 51 | [Judge prompt v3: self-contained, intent-aware, mirrored language](./51-judge-prompt-v3.md) | 9 | Heavy | Make every generated examiner line sound like a person who listened: it knows the question just asked, reacts. |
| 52 | [Spoken phrase set and voice output](./52-spoken-phrases-and-voice-output.md) | 9 | Standard | Replace the small fixed phrase set with a natural, varied, gender-aware set in Urdu and English, and stop voice. |
| 53 | [Session wiring for intents, transitions and the grace window](./53-session-intent-wiring.md) | 10 | Heavy | Connect intents to what the student hears, so each scenario in spec 45 §2 plays out naturally end to end. |
| 54 | [Client turn-taking and control messages](./54-client-turn-taking.md) | 9 | Standard | Stop the browser from missing short or quiet answers and let the student ask to hear the question again or for. |
| 55 | [Live interview controls and captions](./55-live-interview-controls-ui.md) | 11 | Standard | Give the student calm, obvious controls and context during the interview so it feels guided, not robotic. |
| 56 | [Scripted interview scenario evaluation](./56-interview-scenario-eval.md) | 10 | Heavy | Prove with real model calls that the examiner behaves like a good human examiner in every scenario, before a. |
| 57 | [Interview length fits the assignment](./57-content-sized-interview-length.md) | 11 | Heavy | End the interview once each core concept has a clear outcome. |
| 58 | [Humanised interview acceptance pass](./58-humanised-interview-acceptance.md) | 12 | Heavy | Confirm specs 45–56 work together in the browser and record what still needs a human ear. |
| 59 | [Round-4 redesign and open-window interview decisions](./59-redesign-and-open-window-decisions.md) | 13 | Heavy | Record the two decisions every later spec in 60–77 builds on: the new visual direction, and interviews that st. |
| 60 | [Open-window access grants](./60-open-window-grants.md) | 14 | Heavy | New assignments open to every student until the deadline instead of handing out time slots (spec 59 §2). |
| 61 | [Teacher-chosen retakes](./61-retake-api.md) | 15 | Heavy | Let a teacher give a retake to any students they choose, before or after the deadline (spec 59 §3). |
| 62 | [Teacher views for open windows and retakes](./62-teacher-read-models-open-window.md) | 16 | Heavy | Give the teacher screens everything the round-4 design shows: who has taken it, who hasn't, open retakes, and. |
| 63 | [Student window states and joining any time](./63-student-window-and-join.md) | 17 | Heavy | Let a student start whenever they are ready before the deadline, and see a retake when the teacher gives one. |
| 64 | [Client contract for deadlines and retakes](./64-client-contract-open-window.md) | 18 | Standard | Mirror the server changes of specs 60–63 in the client types and API calls, so the screen specs can use them. |
| 65 | [Round-4 tokens, fonts and motion utilities](./65-tokens-fonts-and-motion.md) | 14 | Heavy | Swap the app's materials to the approved round-4 design system in one place, so every later screen spec only c. |
| 66 | [Round-4 UI primitives](./66-ui-primitives-round4.md) | 15 | Heavy | Give every screen spec the same small set of building blocks, styled exactly as [Component conventions](DESIGN. |
| 67 | [App shell and sidebar](./67-app-shell-round4.md) | 19 | Standard | Rebuild the shell exactly as [Layout conventions](DESIGN-SYSTEM.md#layout-conventions) describe, with the assi. |
| 68 | [Teacher home](./68-teacher-home-round4.md) | 19 | Standard | Open the teacher's day with what needs them, then every assignment at a glance (`design/v3/home.html`). |
| 69 | [New assignment and preparing](./69-new-assignment-round4.md) | 19 | Standard | Make creating an assignment "upload and set a deadline" and nothing else (`design/v3/create.html`). |
| 70 | [Class results and retakes](./70-class-results-and-retakes.md) | 19 | Heavy | The class view tells the teacher what to re-teach and lets them give retakes in two clicks (`design/v3/results. |
| 71 | [Student report](./71-student-report-round4.md) | 19 | Standard | Show one student's mark, where understanding broke, and the proof (`design/v3/report.html`). |
| 72 | [Topics page](./72-topics-round4.md) | 16 | Standard | Show what every student is judged against (`design/v3/plan.html`). |
| 73 | [Student: my interview](./73-my-interview-round4.md) | 19 | Standard | A student sees that it is open, how long they have, and starts when ready (`design/v3/my-interview.html`). |
| 74 | [Live interview screen](./74-live-interview-round4.md) | 16 | Standard | Make the conversation calm and legible: who is talking, the question, what you said (`design/v3/live.html`). |
| 75 | [Sign-in, onboarding and classroom pages](./75-other-pages-round4.md) | 20 | Standard | Bring every remaining screen into the round-4 look so nothing feels like the old app. |
| 76 | [Browser flows and visual baselines for round 4](./76-round4-browser-flows-and-baselines.md) | 21 | Heavy | Prove the redesigned app and the deadline-and-retake flow work in a real browser, and lock the new look in vis. |
| 77 | [Round-4 acceptance pass](./77-round4-acceptance-pass.md) | 22 | Heavy | Confirm specs 59–76 hold together from a clean install and nothing from the old look or slot scheduling remain. |
| 83 | [Conversational interview decisions](./83-conversational-interview-decisions.md) | 22 | Heavy | Automatic end of answer, dig until clear, 5 to 12 minutes, no skipped topics. Read first. |
| 84 | [Live speech and judge probe](./84-live-speech-and-judge-probe.md) | 23 | Standard | Real recordings through transcription and the judge, before any threshold is fixed. |
| 85 | [Conversation contracts and settings](./85-conversation-contracts-and-settings.md) | 23 | Heavy | Point coverage, reply parts, stored turn details, settings. |
| 86 | [Prepared follow-up for every understanding point](./86-prepared-point-follow-ups.md) | 23 | Standard | A ready-recorded follow-up for every understanding point, plus holding lines. |
| 87 | [Answers transcribed in Hindi script](./87-hindi-script-answers.md) | 23 | Standard | Understand and show answers transcribed in Hindi script. |
| 88 | [Automatic end-of-answer decision](./88-automatic-end-of-answer.md) | 24 | Heavy | Decide when an answer has ended, even in a noisy room. |
| 89 | [One transcription connection per interview](./89-interview-long-transcription.md) | 24 | Heavy | One transcription connection kept open for the whole interview. |
| 90 | [Understanding coverage tracker](./90-understanding-coverage-tracker.md) | 24 | Heavy | Track each understanding point and pick the weakest one next. |
| 91 | [Conversational examiner prompt and wording checks](./91-conversational-examiner-prompt.md) | 24 | Heavy | Replies that use the student's own words and target the weak point. |
| 92 | [Fair marking of points never asked](./92-fair-marking-of-unasked-points.md) | 24 | Standard | Points never asked about stop costing marks; teacher sees examiner faults. |
| 93 | [Dig-deeper policy and interview length](./93-dig-deeper-policy.md) | 25 | Heavy | Up to 5 follow-ups per topic, a return to weak topics, 12-minute stop. |
| 94 | [Examiner reply stream](./94-examiner-reply-stream.md) | 25 | Heavy | Streamed reply that is patient, fails part by part and reports why. |
| 95 | [Hands-free listening in the live session](./95-hands-free-listening.md) | 25 | Heavy | The live session ends answers by itself and keeps late words. |
| 96 | [Conversational replies in the live session](./96-conversational-replies.md) | 26 | Heavy | Early replies, one natural voice line, prepared follow-ups on failure. |
| 97 | [Live screen without the Done button](./97-live-screen-without-done-button.md) | 26 | Standard | Removes the Done button; microphone stays on until the examiner speaks. |
| 98 | [Conversation quality test and live tuning](./98-conversation-quality-and-live-tuning.md) | 27 | Heavy | Eight scripted students and real recordings; sets final values. |
| 99 | [Conversational interview acceptance](./99-conversational-interview-acceptance.md) | 28 | Heavy | Browser flows, one real interview, before-and-after numbers. |
| 100 | [Round 5 design decisions](./100-round5-design-decisions.md) | 29 | Heavy | What was approved, and what stays as it is. |
| 101 | [Tokens, font and component styles](./101-tokens-and-font-round5.md) | 30 | Heavy | The new colours, font, spacing and component styles exist in the app, and the old sage and serif-like look is gone. |
| 102 | [Course summaries for the teacher (server)](./102-teacher-course-read-models.md) | 30 | Heavy | Two read-only endpoints give the course pages their numbers: every course of a teacher at once, and one course with each student's marks. |
| 103 | [Course routes and client contract](./103-course-routes-and-client-contract.md) | 31 | Standard | The client can call the new endpoints and every new page has an address. |
| 104 | [Charts and shared parts](./104-charts-and-shared-parts.md) | 31 | Standard | One set of shared parts and charts that every page uses. |
| 105 | [Course sidebar and phone header](./105-course-sidebar.md) | 32 | Heavy | Both roles get the approved sidebar with their courses, and phones get the course menu and tabs. |
| 106 | [All courses](./106-all-courses-page.md) | 32 | Standard | A teacher sees every course, what needs them, and how many interviews were taken. |
| 107 | [Course overview](./107-course-overview-page.md) | 32 | Standard | Opening a course shows how the class is doing and what to do next. |
| 108 | [Assignments page](./108-assignments-page.md) | 32 | Standard | A teacher sees all assignments of one course and can filter them. |
| 109 | [Students page with marks](./109-students-page.md) | 32 | Standard | A teacher sees every student's marks across the course in one grid, and manages who is in the course. |
| 110 | [Results of one assignment](./110-results-page-round5.md) | 32 | Heavy | The results page has the approved look and keeps everything it does today. |
| 111 | [Student report and full transcript](./111-student-report-round5.md) | 32 | Heavy | The report has the approved look, and the whole interview has its own section as an easy-to-read chat. |
| 112 | [New assignment, preparation and topics](./112-create-flow-round5.md) | 32 | Standard | Creating an assignment has the approved look, with a live view of what students will see. |
| 113 | [Student home](./113-student-home-round5.md) | 32 | Heavy | The student's home shows the next interview first, then progress, deadlines and interview length. |
| 114 | [Student course page](./114-student-course-page.md) | 33 | Standard | A student can open one course and see its interviews. |
| 115 | [Get ready page](./115-get-ready-page.md) | 32 | Heavy | The sound and microphone check happens once, on its own page, right before the interview. |
| 116 | [Live interview](./116-live-interview-round5.md) | 33 | Heavy | The live interview shows who has the floor with the sliding blue half. |
| 117 | [Sign in, joining and new course](./117-entry-pages-round5.md) | 33 | Standard | The first pages people see match the new design, and every page is reachable. |
| 118 | [Round 5 browser flows](./118-round5-browser-flows.md) | 34 | Heavy | One browser test or more per flow, with accessibility and width checks. |
| 119 | [Round 5 verification pass](./119-round5-verification-pass.md) | 35 | Heavy | Clean builds, both suites, screen by screen comparison, documents updated. |
| 120 | [Interview recording decisions](./120-interview-recording-decisions.md) | R0 | Heavy | What is saved, where, for how long and who can listen. |
| 121 | [Recording table and settings](./121-recording-data-and-settings.md) | R1 | Heavy | One additive table and two settings, off by default. |
| 122 | [Interview recorder](./122-interview-recorder.md) | R1 | Heavy | Cuts both voices into ordered pieces and saves them in the background. |
| 123 | [Record live interviews](./123-record-live-interviews.md) | R2 | Heavy | Connects the recorder to the live session and to private storage. |
| 124 | [Recording API and automatic deletion](./124-recording-api-and-cleanup.md) | R2 | Heavy | Two owner-only endpoints and the worker's deletion of old audio. |
| 125 | [Listen in the student report](./125-listen-in-the-report.md) | R3 | Heavy | Play the whole interview or one transcript line. |
| 126 | [Tell students they are recorded](./126-tell-students-about-recording.md) | R2 | Standard | A clear notice before the interview starts. |
| 127 | [Local trial database](./127-local-trial-database.md) | R2 | Standard | Run everything on the laptop without the live database. |
| 128 | [Recording browser flows](./128-recording-browser-flows.md) | R4 | Heavy | Listening, one line, a failure, and the student notice. |
| 129 | [Recording verification pass](./129-recording-verification-pass.md) | R5 | Heavy | All checks on the finished feature, locally. |
| 130 | [Decisions for continuing after a lost connection](./130-rejoin-decisions.md) | J0 | Heavy | 5 minutes in total, 3 returns, the clock stops, and the teacher is warned. |
| 131 | [Offline rules and data](./131-offline-rules-and-data.md) | J1 | Heavy | The limits, the arithmetic and two additive columns. |
| 132 | [Room for students who return together](./132-room-for-returning-students.md) | J1 | Standard | A class on one network is not refused. |
| 133 | [Save each disconnection](./133-save-each-disconnection.md) | J2 | Heavy | Notices, stores and limits every lost connection. |
| 134 | [End and mark at the limit](./134-end-and-mark-at-the-limit.md) | J2 | Heavy | Marked as incomplete and flagged for the teacher. |
| 135 | [Disconnections in the server's answers](./135-disconnections-in-the-answers.md) | J2 | Standard | Real interview length, and the disconnections in the report. |
| 136 | [The browser reconnects by itself](./136-browser-reconnects-by-itself.md) | J2 | Heavy | Notices lost internet at once and keeps trying until the limit. |
| 137 | [Stop the interview clock while offline](./137-stop-the-interview-clock.md) | J3 | Heavy | The student keeps the time they had left. |
| 138 | [What the student sees](./138-what-the-student-sees.md) | J3 | Standard | A countdown, clear words and an honest ending. |
| 139 | [What the teacher sees](./139-what-the-teacher-sees.md) | J3 | Standard | The reason, the disconnections and a retake button. |
| 140 | [Rejoin browser flows](./140-rejoin-browser-flows.md) | J4 | Heavy | Dropping, returning, the limit and the retake. |
| 141 | [Rejoin verification pass](./141-rejoin-verification-pass.md) | J5 | Heavy | All checks on the finished feature, locally. |
| 142 | [Decisions for a more conversational examiner](./142-conversation-style-decisions.md) | K0 | Heavy | How the examiner should talk, and who decided it. |
| 143 | [Contracts and settings for the new style](./143-conversation-contracts.md) | K1 | Standard | Stored details, message fields, voice speed setting. |
| 144 | [Check for one short question](./144-one-question-check.md) | K1 | Standard | Finds double, long and turned-around questions. |
| 145 | [Different questions for each student](./145-question-variety.md) | K1 | Standard | Topic order, first question, kind of follow-up and examples differ. |
| 146 | [Recognise by meaning that a student did not understand](./146-not-understood-phrases.md) | K1 | Standard | The model decides by meaning, in any language; the list is only a shortcut. |
| 147 | [The same question in easier words](./147-simplify-question.md) | K2 | Heavy | Easier words, then an example, then small parts. |
| 148 | [The examiner talks more naturally](./148-examiner-talks-naturally.md) | K2 | Heavy | Short, one thing, fewer "You said". |
| 149 | [Easier prepared questions, and more of them](./149-easier-and-more-questions.md) | K2 | Standard | Five first questions for each topic, easier words. |
| 150 | [Three steps before moving on](./150-three-steps-policy.md) | K2 | Heavy | Counts the steps; asking costs nothing. |
| 151 | [Up to 15 minutes when it is needed](./151-up-to-fifteen-minutes.md) | K3 | Heavy | More time only while core points are open. |
| 152 | [Slower voice and moving end time in the browser](./152-browser-slower-voice.md) | K2 | Standard | 0.9 speed with the same pitch; the cue follows more time. |
| 153 | [Friendly short lines](./153-friendly-lines.md) | K1 | Standard | Reacts at once; students learn they may ask. |
| 154 | [Use it all in the live interview](./154-use-it-in-the-interview.md) | K4 | Heavy | Wires everything into the live interview. |
| 155 | [Browser flows for the new style](./155-conversation-browser-flows.md) | K5 | Heavy | Rewording, more time, speed and the Get ready text. |
| 156 | [Verification pass for the new style](./156-conversation-verification-pass.md) | K6 | Heavy | All checks on the finished change, locally and free. |

## Waves

```
W0: 00
W1: 01 02 03 04 05 06 07
W2: 08 09 10 11 12 13 14 16 24
W3: 15 17 18 20 21 25 26 27 28 29 30 31
W4: 19 22 32
W5: 23 40 41
W6: 33 38 44
W7: 34 35 36 37 39 42 43
```

Check it against `orchestro specs graph specs/`; if they disagree, this list is wrong. Critical path:
00 → 03 → 12 → 21 → 22 → 23 → 33 → 34. Numbers follow the product layers rather than strict wave order (16 and 24 sit in
wave 2), which is allowed because every dependency still points to a lower number.

**Humanised examiner (specs 45–57, 2026-12-12):** W8 46 47 → W9 48 49 50 51 52 54 → W10 53 56 → W11 55 57 → W12 58.

**Continue after a lost connection (specs 130–141, planned 2026-12-17):** J0 130 → J1 131 132 → J2 133 134 135 136 → J3 137 138 139 → J4 140 → J5 141. Decisions: [spec 130](./130-rejoin-decisions.md).

**Round-4 redesign + open windows (specs 59–77, 2026-12-12):** W13 59 → W14 60 65 → W15 61 66 → W16 62 72 74 → W17 63 → W18 64 → W19 67 68 69 70 71 73 → W20 75 → W21 76 → W22 77. Decisions: [spec 59](./59-redesign-and-open-window-decisions.md).
Decisions in [spec 45](./45-humanised-examiner-decisions.md).

**Conversational interview (specs 83–99, 2026-12-14):** W22 83 → W23 84 85 86 87 → W24 88 89 90 91 92 → W25 93 94 95 → W26
96 97 → W27 98 → W28 99. Decisions: [spec 83](./83-conversational-interview-decisions.md). Cause of the problems:
[diagnosis](../docs/research/conversational-interview-diagnosis.md). Numbers 78–82 stay reserved for the round-4 follow-ups
named in `docs/research/round4-verification.md`; spec 97 covers the live-copy item of 78.

### Running specs 83–99

Two steps need real calls and a person, so run the set in three parts:

1. `scripts/codex-run-specs.sh 84 87`. Then record about 10 short answers as `server/scripts/latency-samples/README.md`
   describes and run the probe. Do not start part 2 until `docs/research/live-probe-results.md` has real tables.
2. `scripts/codex-run-specs.sh 88 98`. Before this, include 97 in the runner's snapshot-refresh range, because removing the
   button changes the two live-screen baselines. Afterwards run the live evaluation of spec 98.
3. `scripts/codex-run-specs.sh 99 99`, then one real interview on a newly created assignment.

## Dependency order

| Spec | Depends on |
|---|---|
| 00 | — |
| 01 | 00 |
| 02 | 00 |
| 03 | 00 |
| 04 | 00 |
| 05 | 00 |
| 06 | 00 |
| 07 | 00 |
| 08 | 03 |
| 09 | 02 |
| 10 | 03 |
| 11 | 03 |
| 12 | 02, 03 |
| 13 | 04 |
| 14 | 02, 06 |
| 15 | 03, 09 |
| 16 | 02, 03 |
| 17 | 03, 09 |
| 18 | 03, 09 |
| 19 | 08, 14, 15 |
| 20 | 14 |
| 21 | 12 |
| 22 | 01, 05, 10, 11, 20, 21 |
| 23 | 16, 17, 18, 19, 22 |
| 24 | 07 |
| 25 | 07, 13 |
| 26 | 07, 13 |
| 27 | 07, 13 |
| 28 | 07, 13 |
| 29 | 07, 13 |
| 30 | 07, 13 |
| 31 | 13, 24 |
| 32 | 25, 26, 27, 28, 29, 30, 31 |
| 33 | 01-32 |
| 34 | 00-33 |
| 35 | 22, 24, 31, 33 |
| 36 | 04, 13, 33 |
| 37 | 33 |
| 38 | 23 |
| 39 | 33 |
| 40 | 22, 24 |
| 41 | 08, 22 |
| 42 | 33 |
| 43 | 33 |
| 44 | 23, 32 |
| 45 | 22, 33 |
| 46 | 45 |
| 47 | 45 |
| 48 | 47 |
| 49 | 46, 47 |
| 50 | 46 |
| 51 | 46 |
| 52 | 46, 47 |
| 53 | 49, 50, 51, 52 |
| 54 | 46 |
| 55 | 53, 54 |
| 56 | 50, 51 |
| 57 | 49, 50, 53 |
| 58 | 48, 55, 56, 57 |
| 59 | 58 |
| 60 | 59 |
| 61 | 60 |
| 62 | 61 |
| 63 | 62 |
| 64 | 60, 61, 62, 63 |
| 65 | 59 |
| 66 | 65 |
| 67 | 64, 66 |
| 68 | 64, 66 |
| 69 | 64, 66 |
| 70 | 64, 66 |
| 71 | 64, 66 |
| 72 | 66 |
| 73 | 64, 66 |
| 74 | 66 |
| 75 | 66, 67 |
| 76 | 67, 68, 69, 70, 71, 72, 73, 74, 75 |
| 77 | 76 |
| 83 | 76 |
| 84 | 83 |
| 85 | 83 |
| 86 | 83 |
| 87 | 83 |
| 88 | 84, 85, 87 |
| 89 | 84, 85 |
| 90 | 85 |
| 91 | 85 |
| 92 | 85 |
| 93 | 90 |
| 94 | 91 |
| 95 | 88, 89 |
| 96 | 86, 93, 94, 95 |
| 97 | 95 |
| 98 | 96 |
| 99 | 92, 97, 98 |
| 100 | 99 |
| 101 | 100 |
| 102 | 100 |
| 103 | 102 |
| 104 | 101 |
| 105 | 103, 104 |
| 106 | 103, 104 |
| 107 | 103, 104 |
| 108 | 103, 104 |
| 109 | 103, 104 |
| 110 | 104 |
| 111 | 104 |
| 112 | 104 |
| 113 | 103, 104 |
| 114 | 113 |
| 115 | 103, 104 |
| 116 | 115 |
| 117 | 105 |
| 118 | 100-117 |
| 119 | 100-118 |
| 120 | 119 |
| 121 | 120 |
| 122 | 120 |
| 123 | 121, 122 |
| 124 | 121 |
| 125 | 124 |
| 126 | 121 |
| 127 | 121 |
| 128 | 120-127 |
| 129 | 120-128 |
| 130 | 129 |
| 131 | 130 |
| 132 | 130 |
| 133 | 131 |
| 134 | 131 |
| 135 | 131 |
| 136 | 131 |
| 137 | 133 |
| 138 | 135, 136 |
| 139 | 134, 135 |
| 140 | 130-139 |
| 141 | 130-140 |
| 142 | 141 |
| 143 | 142 |
| 144 | 142 |
| 145 | 142 |
| 146 | 142 |
| 147 | 143, 144, 145 |
| 148 | 144, 145 |
| 149 | 144 |
| 150 | 143 |
| 151 | 150 |
| 152 | 143 |
| 153 | 142 |
| 154 | 146, 147, 148, 151, 153 |
| 155 | 142-154 |
| 156 | 142-155 |

## Status shorthand

- **Not started** — nothing done yet
- **In progress** — actively being worked, or resumed from a stopped session
- **Blocked** — waiting on a decision or another spec
- **Done** — done-when checklist fully checked, and actually verified

## Open questions

- **Hindi-script transcripts for teachers (spec 87).** Captions become readable, but the stored answer and the quotes on the
  report keep the provider's original script. Default: leave as is until spec 84 shows whether a language setting fixes it.
- **Interrupting the examiner (spec 83 §3).** Left out by the user on 2026-12-14. Revisit after a real interview.
- **Spec numbers above 99.** Validate with `python3 scripts/validate-specs.py specs` (a copy of the skill's validator that accepts three
  digits). `scripts/codex-run-specs.sh` still handles two digits only; specs 100–119 are built by Claude.
- **Examiner voice, gender and Urdu script (spec 48).** Chosen by the user by ear from the audition page;
  default until then: neutral phrasing, Roman Urdu, current voice.
- **Name use.** Default: first name in greeting and closing only (spec 45 §4).

- **Unreached core topic.** Default in spec 00: counts 0 if the student used the time; excluded with "incomplete"
  only after a technical failure. Confirm or change before spec 03 merges.
- **Who sees marks.** Default: teacher only; students see "Your teacher will receive the results". Confirm before
  specs 17 and 30 merge.
- **Latency outcome.** If spec 01 measures p50 perceived gap above 1.5 s, a new decision spec is needed before 22.
- **Roman-Urdu display transcripts.** Spec 12 may produce them at marking time; if skipped, transcripts show the raw
  STT text. Decide whether this matters to teachers.

## Known gaps

- **Validator, conversation specs 142–156 (2026-12-17):** the errors about a second browser spec (155) and verification pass (156) are accepted, as for 140 and 141.
- **Real quality of the rewording** is not proven by any spec, because the user wants no paid test runs.
- **Open question:** may the examiner explain a question in Urdu when the student asks in Urdu? It speaks English today.
- **Validator, rejoin specs 130–141 (2026-12-17):** 4 errors accepted. The validator expects one browser spec and one verification pass in the whole set; 140 and 141 are the ones of this feature, as 128/129 and 118/119 were of theirs.

- **Validator, round 5:** 16 errors accepted after the build, listed in `docs/planning/validator.md`. Five are finished specs that cite files the redesign replaced.

- **Two browser specs:** spec 33 is the original one, spec 118 updates it for round 5. The validator expects one; accepted.

- **Specs 83–99 and the browser suite:** the one end-to-end spec is 33, so browser flows for this set are listed in spec 99 and
  run by the spec runner's browser gate, as in rounds 3 and 4.
- **Validator warnings for specs 83–99:** accepted. Spec 83 has no issue number because it is a decision record; `conversationEval.*`
  and the acceptance report are top-level outputs.
- **Transcription cost:** one open connection sends a little silent audio while the examiner speaks. Spec 84 records how much
  is needed.
- **Many students at once (2026-12-12):** with open windows (spec 59 §2) there is no limit on simultaneous interviews; speech and voice provider limits are untested at class scale. Spec 77 records it as a follow-up.
- **Visual baselines during the redesign:** specs 65–75 run the browser gate with snapshot updates; spec 76 reviews every baseline against `design/v3/` by eye.

- **Browser tests for the new live controls (specs 54–55).** Not written in 46–57 because only spec 33 writes e2e
  tests; the runner's Playwright gate still runs the existing suite after every spec. Follow-up after 57.

- The validator reports 50 "creates X but no other spec mentions it" warnings. Accepted: they are files used only
  inside their own spec (page view-models, prompt builders, controllers behind their router, `*.default.ts` wiring
  imported by routes/jobs/socket) or top-level outputs (migration, research docs, `main.tsx`, `index.ts`). Every
  router is mounted by spec 23, every page routed by spec 32, the socket mounted by spec 22, and every user flow is a
  row in spec 33's flow table.
- Spec 00 is `Done` with no GitHub issue: it is a decision record written by the planning session.

- Specs 01, 06, 08 and 22 each have one `[requires: …]` check that needs real provider keys; unit tests cover the
  logic, the real-provider proof runs when keys are available.
- Old-engine database columns stay (no destructive migration); a later cleanup spec can drop them once old data is
  no longer needed.
- The verification pass exceeds the usual spec length because its Log contains evidence for all 34 prior specs and all
  12 invariants. Spec 40 owns a standalone research report as its final measurement artifact.
