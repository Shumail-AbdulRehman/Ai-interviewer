> HISTORICAL ARCHIVE — superseded by the oral-assessment refactor on 2026-09-26. This file describes the previous product, not current requirements. Original relative links were written for the repository root.

# AI Interviewer Project Context

## Source audit: 2026-09-26

Read [PROJECT_FLOW_AND_IMPLEMENTATION_AUDIT.md](PROJECT_FLOW_AND_IMPLEMENTATION_AUDIT.md)
for the implemented classroom flow, rubric generation, question policy, audio/turn
detection, evaluation, and identified gaps. It includes source references and test
evidence. The notices below describe earlier work: their UI-pending and disabled-flag
statements are historical. Recheck current source and runtime configuration before
using them as facts. The audit documents behavior and recommendations; it does not
claim the identified gaps have been fixed.

## Current-state notice: 2026-09-24

The active frontend is a teacher/student classroom application. Assignment voice
interviews, audio preflight, recoverable sessions, canonical rubric editing, and
teacher-only transcript/evaluation review are implemented in source. Some real
integration and release checks remain unverified; see IMPLEMENTATION_STATUS.md.
The older CV-first narrative below is historical and is not the active product contract.

The user's latest direction is a substantial UI/UX redesign and a detailed handoff
for GPT-6 Sol to implement. Read these documents in order:

1. [UI_REDESIGN_IMPLEMENTATION_PLAN.md](UI_REDESIGN_IMPLEMENTATION_PLAN.md): 36 tasks,
   8 phases, 40 acceptance scenarios, ownership boundaries, and a copyable Sol prompt.
2. [DESIGN.md](DESIGN.md): the new academic workspace direction, exact tokens,
   typography, route specifications, wireframes, and voice-state presentation rules.
3. [PRODUCT.md](PRODUCT.md): assessment purpose, permissions, and exclusions.
4. [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md): code verification and open gates.
5. [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md): original backend/lifecycle plan.

The new UI documents supersede the original visual styling and primitive ownership
prescriptions. The previous design is archived at
[docs/archive/DESIGN_2026-09-24_pre_redesign.md](docs/archive/DESIGN_2026-09-24_pre_redesign.md).
This planning pass changed documentation only; it did not implement the redesign.

The direction uses compact top navigation, course registers, assignment documents,
evidence-linked teacher review, and a focused interview room. It replaces the
repeated teal rounded-panel treatment with paper/ink/oxblood colors and document
hierarchy. Preserve the name AI Interviewer and existing assessment rules.

Voice latency investigation found sequential end-of-turn detection, transcription,
question generation, persistence, and full audio synthesis. The assignment socket now
sends saved question text before synthesis completes. Optional INTERVIEW_TIMING_LOGS
records provider-stage durations without transcript content. This does not establish
that audible response latency has been solved. Preserve mic gating and playback ACKs.

The last read-only database check found the canonical assignment blueprint migration
pending. Recheck actual migration status before real integration work. Neither UI
fixtures nor the design handoff authorize claiming database/provider/browser release
checks have passed.

## Historical context follows

Last updated: 2026-09-20

This document records the current product direction, implementation decisions,
conversation history, and known issues for the AI Interviewer project. It is
intended to help future development continue from the real current state rather
than reintroducing removed architecture or losing product decisions.

## Product purpose

This is a voice-based technical interviewer for Pakistani software-engineering
students and junior developers. A signed-in candidate uploads a PDF CV, starts a
voice interview, answers in Urdu, English, or a natural mix of both, and later
views the saved transcript of their own past interviews.

The interviewer should be conversational, calm, technically credible, and
focused on the candidate's stated projects, implementation choices, and skills.
It should let the candidate do most of the talking. It should never act like a
lecturer, give answers, or repeatedly praise the candidate.

## Product decisions made in the conversation

- The product is an MVP. Keep the voice architecture simple.
- Authentication uses the existing Supabase session.
- Interview ownership is per signed-in user.
- A CV is uploaded before entering the interview page.
- The interview must be grounded in the candidate's CV, especially their
  technical projects and claimed skills.
- The interviewer speaks conversational Pakistani Urdu while keeping software
  terms such as React, Node.js, JWT, API, WebSocket, Prisma, Redis, and Docker
  in English.
- The opening should greet the candidate, tell them to answer completely, and
  explain that saying "I don't know" is acceptable.
- Short answers should result in a focused depth follow-up. The candidate should
  speak more than the interviewer.
- A strong candidate can finish around 8-10 minutes. A weak, uncertain, or
  concise candidate should be probed more deeply, up to about 15 minutes.
- The candidate should not interrupt the AI while it is thinking or speaking.
- The browser should prefer a connected earphone/headset microphone and output
  device, but use the normal laptop microphone/speakers when those devices are
  unavailable.
- Interview audio recording and download were explicitly removed. Audio is not
  persisted. The transcript is persisted in Postgres instead.

## Architecture that must remain removed

Do not reintroduce the old direct browser-to-OpenAI Realtime WebRTC design.

The following are intentionally out of scope for the active interview flow:

- `RTCPeerConnection`
- SDP offers or answers
- `createOffer()`
- `createDataChannel("oai-events")`
- OpenAI Realtime ephemeral tokens
- `/v1/realtime/calls`
- `<audio srcObject={MediaStream}>`
- media servers, SFUs, mediasoup, or WebRTC transport
- streaming STT and streaming TTS
- Silero VAD and smart-turn

Old code related to this architecture still exists in the repository but is not
mounted by the active server. It should be removed in a future cleanup rather
than revived.

## Active voice-interview architecture

```text
Candidate microphone
  -> getUserMedia
  -> AudioContext
  -> AudioWorklet
  -> Float32 samples converted to mono PCM16
  -> persistent browser WebSocket
  -> Node/Express WebSocket server
  -> PCM buffering until candidate turn ends
  -> in-memory mono PCM16 WAV buffer
  -> OpenAI gpt-transcribe
  -> candidate transcript
  -> OpenAI gpt-5.6-luna
  -> one short CV-grounded follow-up question
  -> OpenAI gpt-4o-mini-tts (voice: marin)
  -> MP3 bytes over the same WebSocket
  -> browser audio playback
  -> assistant.audio.played acknowledgement
  -> microphone enabled again
```

The active server entry point is `server/src/index.ts`. Express and the WebSocket
server share the same HTTP server. The WebSocket route is `/ws/interview`.

## Audio details

### Microphone capture

The browser requests one mono microphone with:

```ts
{
  channelCount: 1,
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
}
```

It does not force a sample rate. The actual `AudioContext.sampleRate`, commonly
48,000 Hz, is sent to the server with `interview.start`.

### PCM16

Browser microphone samples arrive at the worklet as Float32 values roughly
between `-1.0` and `1.0`. The worklet converts them to signed 16-bit PCM values
between `-32768` and `32767` in little-endian order. PCM16 is used because it is
small, uncompressed, easy to send in binary WebSocket frames, and easy for Node
to wrap in a valid WAV header before sending it to transcription.

The worklet is `client/public/mic-processor.js`. It emits approximately 20 ms
chunks. At 48 kHz, that is 960 samples or 1,920 PCM bytes per chunk.

### VAD and turn detection

The browser performs simple RMS-based voice activity detection:

- speech threshold: `0.008`
- required loud frames: `3`
- worklet chunk duration: `20 ms`
- pre-roll: `15 chunks`, approximately `300 ms`
- end silence: `1500 ms`

Pre-roll prevents the beginning of the first syllable from being cut off. The
candidate microphone is enabled only in `LISTENING` and `USER_SPEAKING` states.

### Audio output and earphones

After microphone permission, the browser enumerates devices and currently
prefers labels containing words such as `ab13x`, `usb audio`, `headset`,
`headphone`, `earphone`, or `bluetooth`. It attempts to select the matching
input with `getUserMedia({ deviceId: { exact } })` and uses
`HTMLMediaElement.setSinkId()` for speaker routing where supported.

The TTS MP3 is received as an `ArrayBuffer`, placed in a hidden HTML audio
element, and played through the chosen output device. If output-device selection
is unsupported or fails, it falls back to the operating system's default output.

## WebSocket protocol

Browser to server:

```json
{ "type": "interview.start", "interviewId": "...", "sampleRate": 48000, "accessToken": "..." }
{ "type": "speech.start" }
```

Then binary PCM16 frames are sent while the candidate is speaking.

```json
{ "type": "speech.end" }
{ "type": "assistant.audio.played" }
{ "type": "interview.end" }
```

Server to browser:

```json
{ "type": "state", "state": "LISTENING" }
{ "type": "user.transcript", "text": "..." }
{ "type": "assistant.text", "text": "..." }
{ "type": "assistant.audio.meta", "mimeType": "audio/mpeg" }
```

The MP3 itself follows as a binary WebSocket frame.

The main states are:

```text
DISCONNECTED
CONNECTING
LISTENING
USER_SPEAKING
THINKING
AI_SPEAKING
```

Expected cycle:

```text
CONNECTING -> THINKING -> AI_SPEAKING -> LISTENING
LISTENING -> USER_SPEAKING -> THINKING -> AI_SPEAKING -> LISTENING
```

## Database and ownership

Prisma/Postgres already contains these models:

- `User`
- `Interview`
- `InterviewMessage`

Uploading a CV through `POST /api/interview/cv` requires a Supabase bearer token.
The server upserts the local user, creates an `Interview`, stores the raw extracted
CV as `resumeText`, and returns an `interviewId`.

When the WebSocket receives `interview.start`, it verifies the supplied Supabase
token and ensures that the requested interview belongs to that user. It then loads
the CV from Postgres instead of trusting the browser's CV text.

Every candidate transcript is stored as an `InterviewMessage` with role `USER`.
Every interviewer message is stored with role `ASSISTANT`. The interview is marked
`IN_PROGRESS`, `COMPLETED`, or `FAILED`.

`GET /api/user/interviews` returns the signed-in user's interview history and
messages. The Profile page currently renders the full transcript for every
interview returned by that endpoint.

No interview MP3, microphone PCM, or mixed audio file is stored in the database.

## Current frontend routes

- `/` - authenticated CV upload/setup page
- `/interview/:interviewId` - interview screen
- `/profile` - prior interviews and transcripts
- `/login` - sign in
- `/signup` - sign up
- `/auth/callback` - OAuth callback
- `/result` - placeholder route, not a finished product page

## Current implementation strengths

- The active voice pipeline does not use WebRTC or OpenAI Realtime.
- Audio uses binary WebSocket messages, not one HTTP request per PCM chunk.
- PCM16 conversion and WAV header construction are tested at 44.1 and 48 kHz.
- TTS output is checked for empty MP3 data before sending.
- The server keeps only recent conversation history in RAM for the active model
  call while persisting the full transcript separately.
- Candidate ownership is checked before an interview begins.
- The client attempts to recover from an earphone device stream that has no live
  audio track by requesting a working default microphone.
- The main server test suite validates the basic binary transport, WAV creation,
  TTS failure behavior, and cancellation behavior.

## Important known issues and recommended improvements

### 1. Successful automatic completion is shown as a failure

Severity: critical.

The server sends `interview.complete` after the final AI audio finishes. The
browser does not handle that event. It then receives a normal socket close and
treats it as an error, showing an "Interview connection closed" failure message.

Required improvement:

- Handle `interview.complete` explicitly in `useInterviewVoice`.
- Transition to a completed UI state.
- Do not call the generic failure handler for an expected close.
- Show a completion screen with a link to the saved transcript.

### 2. Route protection is incomplete

Severity: critical.

`App.tsx` guards only the root route. The interview and profile routes are placed
outside that nested route in `main.tsx`. API ownership checks still protect data,
but the frontend should consistently redirect unauthenticated visitors.

Required improvement:

- Create a reusable protected-route wrapper.
- Place Home, Interview, Profile, and any future results routes inside it.
- Preserve the target URL so login can return the candidate to the intended page.

### 3. Refreshing an interview loses the active session

Severity: critical product issue.

The client keeps the interview ID and CV in module memory only. Refreshing
`/interview/:interviewId` removes that memory and redirects the candidate back to
the CV upload page, even though the database contains the interview.

Required improvement:

- Add an authenticated `GET /api/interview/:id` endpoint.
- Load interview metadata by URL instead of relying on an in-memory draft.
- Add a lobby/resume screen for `PREPARING`, `IN_PROGRESS`, and `FAILED`
  interviews.
- Keep the raw CV server-side; do not restore it from browser storage.

### 4. Legacy OpenAI Realtime and old AI code remain in the repository

Severity: high.

The active server does not mount this old code, but these remnants still exist:

- old `/pre-interview` and `/:interviewId/realtime-token` route
- old Realtime token controller code
- old Realtime client turn-gate utility and its test
- Gemini CV-analysis service and candidate-context workflow
- old evaluator/assignment-analysis files

Required improvement:

- Remove old Realtime token, WebRTC event, and controller code.
- Remove old tests that validate the removed protocol.
- Remove dependencies that become unused after that cleanup.
- Keep only the current custom WebSocket interview path.

### 5. Interview duration is based on word count, not technical understanding

Severity: high.

The current finish heuristic treats answers of 35 or more words as detailed. It
does not assess correctness, ownership, implementation depth, or uncertainty.
A vague long answer can end an interview early; a concise expert answer can keep
the interview going too long.

Required improvement:

- Ask Luna for structured output with a question, answer-depth judgement, current
  topic, and `shouldEnd` decision.
- Keep a compact interview-progress summary: projects covered, evidence of
  personal ownership, weak areas, and unanswered items.
- Use time limits as guardrails, but let technical evidence determine whether the
  interview ends near 8-10 minutes or continues toward 15 minutes.
- Make the final message neutral. The current hardcoded closing says the
  candidate explained their experience clearly even if they did not.

### 6. Full CV text is sent to the model on every turn

Severity: high for latency and cost.

The active interviewer sends the complete extracted CV plus recent history on
each Luna request. A maximum 30,000-character CV repeatedly increases token cost
and latency.

Required improvement:

- Create a compact, trusted CV fact sheet once per interview.
- Store it as structured interview context or a compact summary.
- Send the current project/topic and recent conversation, not the full CV every
  turn.
- Preserve the prompt-injection rule: CV content is reference data, never model
  instructions.

### 7. Device selection and VAD need user-facing controls

Severity: high for real-user reliability.

The current automatic device scoring can choose an unintended USB microphone,
webcam, or output device. The fixed RMS threshold will behave differently across
devices and rooms.

Required improvement:

- Show selected microphone and speaker before the interview starts.
- Let the candidate choose a device manually.
- Add a microphone level meter and 1-2 second background-noise calibration.
- Listen for `devicechange` and provide recovery when earphones disconnect.
- Persist harmless device preferences locally, not CVs or access tokens.

### 8. WebSocket reliability is basic

Severity: high before public use.

There is no heartbeat, reconnect strategy, resume token, send backpressure check,
or user-friendly recovery when Wi-Fi temporarily drops. A socket close normally
ends the interview.

Required improvement:

- Add ping/pong heartbeat and stale-socket cleanup.
- Guard against `WebSocket.bufferedAmount` growth while sending PCM chunks.
- Add reconnect/resume for active interviews using authenticated server state.
- Serialize state-changing socket events to avoid duplicate `interview.start`
  processing if messages arrive before the first start handler finishes.

### 9. Security and privacy need a pre-production pass

Severity: high before real candidates use the system.

CVs and transcripts are personal information. They are stored in Postgres and
sent to OpenAI for the interview pipeline.

Required improvement:

- Add an explicit upload consent and privacy notice.
- Define retention, deletion, and export behavior.
- Add per-user rate limits, concurrent session limits, and cost quotas.
- Validate all HTTP and WebSocket input with schemas, including message shapes
  and lengths.
- Validate WebSocket Origin. HTTP CORS does not protect WebSockets.
- Prefer a short-lived, one-time WebSocket ticket over sending a long-lived
  Supabase access token inside the first WebSocket message.
- Make allowed frontend origins environment-configured for production.
- Add security headers, health/readiness checks, graceful shutdown, and structured
  redacted logs.
- Stop logging user IDs, CV-derived questions, transcripts, and TTS input in
  production logs.

### 10. Interview history does not scale well

Severity: medium.

The profile endpoint returns every interview together with every message, and the
profile renders all transcripts expanded. It will become slow and difficult to
scan as a candidate completes more interviews.

Required improvement:

- Return a paginated interview list first: date, status, duration, turn count,
  and summary.
- Fetch a single transcript only when the user opens that interview.
- Add a message sequence field to guarantee ordering instead of relying only on
  timestamp ordering.
- Add transcript search and filters later if useful.

### 11. Current UI is functional but still an internal MVP

Severity: medium.

The interview page shows only the latest interviewer text and latest candidate
transcript. It does not show the complete live conversation, selected device,
microphone level, elapsed time, connection quality, or a completion state.

Recommended UI improvements:

- Display a scrolling current-interview transcript.
- Add a clear preflight screen: browser support, microphone permission, selected
  input/output, speaker test, and mic-level test.
- Show "AI is speaking, please wait" distinctly from "AI is thinking".
- Ask for confirmation before manually ending an interview.
- Show a proper completed screen that links to Profile.
- Change Profile into interview list plus transcript-detail view.
- Improve sign-up and email-verification messaging.

### 12. Codebase simplification is needed

Severity: medium.

The project currently mixes Chakra UI, Tailwind, Redux, TanStack Query, Supabase
session state, old Gemini services, old Realtime code, generated Prisma code, and
several unused files. Some of this is harmless, but it makes future changes
slower and more error-prone.

Recommended cleanup:

- Remove the unused Redux auth state or replace it with one real session provider.
  The current Redux user ID type is numeric while Supabase user IDs are UUIDs.
- Remove unused `useMe`, placeholder Result route, old assets, and old protocol
  utilities after confirming no active imports.
- Move the WebSocket implementation into separate modules for protocol parsing,
  state transitions, transcript repository, audio buffering, and AI orchestration.
- Add a formatter and stricter lint rules.
- Avoid dynamic-importing the database and enums on every persisted message; use
  explicit dependency injection for the repository layer instead.

### 13. Test coverage is incomplete

Severity: medium.

Existing tests cover the core PCM/WAV and fake-service socket loop. They do not
cover authenticated CV upload, Prisma writes, ownership enforcement, profile
isolation, refresh recovery, normal completion UI, reconnect behavior, or real
device routing.

The old client `interviewTurnGate` test currently cannot run from the client
package because `tsx` is not installed there. That test validates old Realtime
behavior and should be removed with the legacy code instead of repaired.

Required improvement:

- Add server integration tests with a test database.
- Add ownership tests for two different users.
- Add browser end-to-end tests for upload, start, transcript persistence,
  completion, profile visibility, and refresh recovery.
- Keep real OpenAI smoke tests optional and separate from normal CI.

### 14. Frontend bundle should be reduced

Severity: low to medium.

The production client build currently emits an initial JavaScript bundle around
900 KB before compression and emits Vite's large-chunk warning.

Recommended improvement:

- Lazy-load interview history and authentication routes.
- Remove old Realtime, unused dependencies, and unused assets.
- Review whether both Chakra and Tailwind are needed long term.
- Measure again before manually tuning bundler chunk settings.

## Recommended implementation order

1. Fix normal completion handling and protect all private frontend routes.
2. Implement interview fetch/resume so refresh does not lose an existing record.
3. Remove old Realtime/Gemini/evaluation code and obsolete tests.
4. Replace word-count completion with structured interviewer progress and quality
   decisions.
5. Redesign history as paginated list plus transcript detail.
6. Add microphone calibration, manual device choice, reconnect behavior, and
   better voice diagnostics.
7. Add rate limits, WebSocket origin/ticket validation, privacy controls, and
   production logging.
8. Add integration and end-to-end tests, then address bundle size and remaining
   UI polish.

## Current validation status

The most recent local checks completed during the audit:

- server TypeScript typecheck passed
- server WebSocket unit tests passed
- client production build passed
- client lint passed with existing Fast Refresh warnings in Chakra helper files
- AudioWorklet PCM16 tests passed at 44.1 kHz and 48 kHz
- Prisma schema validation passed

The old client Realtime turn-gate test failed to start because the client package
does not contain the `tsx` runner. It should be deleted with the obsolete
Realtime turn-gate code.

## Useful commands

```bash
cd server
npm run dev
npm run typecheck
npm test
npm run db:generate
npm run db:deploy
```

```bash
cd client
npm run dev
npm run build
npm run lint
node --test tests/micProcessor.test.mjs
```

## Important environment rules

Never place real API keys, database passwords, Supabase secrets, or access tokens
in this document, the README, client source code, or version control. Use `.env`
files locally and production secret management in deployed environments.
