# Current project context — 2026-12-13

Earlier versions of this file (2026-09-30 and before) are in git history; they describe the superseded
assessment-plan flow.

## Read this first

- Product and plan: [specs/README.md](specs/README.md) (spec index, waves, known gaps) and
  [specs/PROGRESS.md](specs/PROGRESS.md) (status of every spec plus a dated log).
- Architecture: [specs/ARCHITECTURE.md](specs/ARCHITECTURE.md). Its HTTP and data-model sections still describe
  the old daily-hour slots (follow-up 82 below); specs 59–64 are the current contract.
- UI: [specs/DESIGN-SYSTEM.md](specs/DESIGN-SYSTEM.md), transcribed from the approved prototype in
  [design/v3/](design/v3/) (approved 2026-12-12). [design/README.md](design/README.md) records how it was chosen.
- Latest verification: [docs/research/round4-verification.md](docs/research/round4-verification.md).

## Product, as built

1. The teacher creates an assignment: title, PDF and one deadline ("Students can take it until"). There are
   no daily hours and no per-student slots.
2. A background worker prepares it: `READ_PDF → BUILD_GUIDE → MAKE_AUDIO → SCHEDULE → PUBLISH`. BUILD_GUIDE asks
   the AI for a topic guide (3+ topics, each citing a PDF section and page, with opening and easier questions in
   Roman Urdu and English). If preparation fails, the teacher sees an error and can try again.
3. Students take a short spoken interview with the AI examiner at any time before the deadline. The interview
   length depends on the content. Each student gets an ORIGINAL grant from publish to `dueAt`, with
   `slotStartsAt` null. Older slot grants still work.
4. After the deadline, the teacher selects students in Class Results and gives them a retake. This creates a
   RETAKE grant that opens now and closes at a time the teacher picks (in the future, at most 60 days away), with
   an optional note of up to 500 characters. Students who are in an interview at that moment are skipped.
5. The latest ready attempt counts. The report shows a score out of 10, the wrong answers and the concepts.
   Student statuses: not_taken, in_interview, marking, marked, edited, marking_failed, missed_deadline,
   retake_open.

Main routes (under `/api`):
- Teacher: `GET /teacher/home`, `POST /classrooms/:classroomId/viva-assignments`, `POST /viva-assignments/:id/pdf`,
  `POST|GET /viva-assignments/:id/prepare`, `GET /viva-assignments/:id/class`, `GET /viva-assignments/:id/topics`,
  `POST /viva-assignments/:assignmentId/retakes`, `GET /viva-attempts/:attemptId/report`,
  `POST /viva-attempts/:attemptId/score`, `POST /viva-attempts/:attemptId/mark/retry`.
- Student: `GET /student/viva`, `POST /student/viva/:assignmentId/join`.
- Live voice: the WebSocket at `/ws/interview`. The old `/viva-participants/:participantId/new-slot` route is
  retired.

## UI (round 4 redesign)

The design combines "paper" and "signal" on a sage background. Tokens:
- canvas `#edf1ec`, ink `#171c18`;
- forest `#1f4d3b` for primary actions;
- ochre `#c98d1c` for warnings and attention;
- clay `#b9472a` for errors and wrong answers.

Fonts are Bricolage Grotesque (display), Figtree (text) and Noto Naskh Arabic (Urdu). Earlier looks were rejected:
white with a serif, dark with many colours, and grey with blue. Round-3 prototypes are in `design/_rejected/`.

## How work gets done

- **Codex implements; Claude plans and monitors.** Specs run through `scripts/codex-run-specs.sh START END`
  (`codex exec -m gpt-6.2-sol`, high effort for Heavy specs, medium otherwise, up to 3 attempts, gates after
  each). The watchdog `scripts/codex-watchdog.sh` exits when the run stops or stalls. Logs are in
  `docs/planning/codex-run/`.
- Codex's sandbox needs `sysctl kernel.apparmor_restrict_unprivileged_userns=0`.
- For specs 64–75, the runner refreshes screenshot baselines. Its prompt also lets Codex update old e2e
  assertions, and mark a test `test.fixme` with "re-enable in spec NN" when it depends on a later spec. Spec 76
  removed all of those.
- Codex's usage limit ran out on 2026-12-13 during spec 77. It resets on **2026-12-19 at 10:21 AM**.
- On 2026-12-13 the user approved one-off fixes by Claude while Codex was unavailable. Each is logged in
  `specs/PROGRESS.md`.

## Status — 2026-12-13

- Specs 00–76 are Done. Spec 77 (the acceptance pass) ran every check and they all passed:
  - 524 server unit tests (after the fixes below);
  - 184 client unit tests;
  - 59 browser checks;
  - both builds.

  It is still marked Blocked only because of the follow-ups below.
- Follow-ups (see [round4-verification.md](docs/research/round4-verification.md)):
  - **78:** the live error message still says "check your slot".
  - **79:** unused round-3 colour names remain in the code.
  - **80:** the dividers in the shared stats strip are missing on Topics and Class Results.
  - **81:** class-scale concurrency is unmeasured. Today the limit is 4 live sockets per IP, 200 per process and
    12 upgrades per minute per IP, so a class sharing one campus IP is capped at 4 interviews at a time.
  - **82:** ARCHITECTURE.md still describes slots.
- Fixed on 2026-12-13 (user-approved, by Claude):
  - The topic-guide question check accepts comma lists ("A, B, aur C ko kaise…?"), the words kis, kin and
    kaunsa, and English wh-words after a short lead-in.
  - After repair, topics whose questions still fail are dropped, as long as 3 or more clean topics remain.
  - Citations accept a heading printed on the cited page when a PDF only splits into "Page N" sections.
  - Files: `server/src/viva/live/judgePrompt.ts`, `server/src/viva/guide/generateTopicGuide.ts` and
    `server/tests/vivaTopicGuide.test.ts`.
- Not yet done: the user's own end-to-end test of the humanised examiner, and a real class-sized load test.

### Planned next: conversational interview (2026-12-14)

Specs 83–99 make the live interview end answers by itself, follow up on weak or half answers, and reply faster. Planned only,
not built. Start with `docs/research/conversational-interview-diagnosis.md`, then `specs/83-conversational-interview-decisions.md`
and the run order in `specs/README.md`.

## Local development

- API: `cd server && npm run dev` (port 3000). Worker: `cd server && npm run worker:dev`. Both use `tsx watch`;
  a change to `.env` needs a manual restart.
- Client: `cd client && npm run dev`. Port 5173 is used by another local project (FullStack-Project), so this
  client runs on **5174**. The live WebSocket checks the browser Origin, so `server/.env` sets
  `CLIENT_ORIGINS=http://localhost:5173,http://localhost:5174`. Without it, the live interview hangs on
  "Reconnecting…".
- Examiner settings in `server/.env`: `VIVA_EXAMINER_LANGUAGE=english`, `ELEVENLABS_LANGUAGE_CODE=en`,
  `VIVA_EXAMINER_GENDER=male`, and `VIVA_SPEECH_SCRIPT` (default `roman`). The guide model is
  `VIVA_GUIDE_MODEL`, falling back to `OPENAI_INTERVIEW_MODEL` (`gpt-5.6-luna`).
- The keys in `.env` are test keys. Never print or commit them.
- Debugging assignment preparation: the worker logs each step and, on failure, a `GUIDE_INVALID` entry with the
  validation issues. A failing PDF can be replayed through `generateTopicGuide` with a throwaway `tsx` script
  that prints the questions and citations.
- E2E: Playwright uses the system Chrome at `/usr/bin/google-chrome`.
