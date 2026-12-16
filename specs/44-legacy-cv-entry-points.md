# Spec 44 — Verify the legacy CV entry points

**Status:** Done
**Depends on:** 23, 32
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `specs/inventory/44-legacy-cv-entry-points.md`
**Reuses:** `ARCHITECTURE.md#protected-files`, `server/src/index.ts`, `server/src/config/env.ts`, `server/.env.example`, `client/src/main.tsx`, `client/src/hooks/useInterviewVoice.ts`

## Goal

Confirm how the retained CV feature is reached when enabled. The retained client hook opens `/ws/interview`,
which now selects Viva. The server's CV socket uses `/ws/legacy-cv` when enabled, and the workspace router
has no retained CV page entry points.

## Scope

- Trace the retained CV launch, route and socket wiring under both flag settings. Compare the provider and
  resume-service baseline differences recorded by spec 34.
- Verify the supported entry points with fake services. Record an explicit compatibility decision for any
  legacy path that cannot be exercised without changing protected files.

## Explicit non-scope

- Changing protected CV source, Viva turn behavior (spec 22), or the workspace's Viva redirects (spec 32).

## Steps

1. Map HTTP and WebSocket routes with the legacy flag enabled and disabled.
2. Check whether the retained client has a supported route and can use the configured CV socket.
3. Record reproducible offline results and the owners of any remaining compatibility decisions.

## Done when

- [x] The Log records route and socket verification for both flag settings, with the disposition of each
      retained entry point and each baseline difference. [static]

## Log

- **2026-12-11** — Verified the CV server entry points in separate processes for `ENABLE_LEGACY_CV=false`
  and `true`. The flag defaults to false in both `server/src/config/env.ts` and `server/.env.example`.
  The parser accepts the strings `true` and `false` and rejects `1`. `ASSIGNMENT_INTERVIEWS_ENABLED` is
  separate and was true in both runs.

  | Entry point | CV disabled | CV enabled |
  | --- | --- | --- |
  | `POST /api/interview/cv` | 404 with or without a bearer token | 401 without a bearer token. With fake auth, PDF extraction and storage, multipart field `resume` returned 200 with `{interviewId, cvText}` and created a PREPARING interview. |
  | `GET /api/user/interviews` | 404 with valid fake auth. The shared user middleware still returns 401 without a bearer token. | 200 with valid fake auth and caller-scoped history, including the new record. 401 without a bearer token. |
  | `POST /api/interview/pre-interview` and `POST /api/interview/:interviewId/realtime-token` | 404 | 404. The older `interview.route.ts` and its controller are retained without a mount. |
  | `/ws/legacy-cv` | Upgrade refused with 403 | 101 from an allowed origin. The real CV handler authenticated the start, loaded the caller's saved CV, sent a question and binary audio, processed one PCM answer and closed with code 1000 after saving COMPLETED. |
  | `/ws/interview` | 101 to Viva. Viva `hello` reached fake activation and returned `ready`. CV `interview.start` returned `BAD_EVENT`. | Same result. |

  Unknown socket paths, a disallowed origin on `/ws/interview`, and a missing origin on `/ws/legacy-cv`
  returned 403. The enabled CV checks passed through the same production upgrade dispatcher as Viva.

- **Workspace compatibility.** Matched the route table from `client/src/main.tsx` with React Router. Both flag
  settings use the same client table. The signed-in root opens the appropriate Viva role home. The retained
  CV Home would post the PDF, cache a draft and navigate to `/interview/:interviewId`. The workspace wildcard
  handles that address and `/profile` as Page not found. There is no mount for the CV Result placeholder
  either. The old `/student/interviews/:attemptId` redirect opens My interviews, and
  `/student/interviews/:assignmentId/live` is the Viva page. Neither starts the CV flow.
  The retained CV hook defaults to the current origin's `/ws/interview` and sends `interview.start` with
  a sample rate, CV text, interview ID and bearer token. Viva expects `hello` with a ticket. The Vite
  development proxy forwards `/ws` to the server, so the mismatch also exists locally. A dedicated CV client
  could point its hook at `/ws/legacy-cv` using `VITE_INTERVIEW_WS_URL`. Both voice hooks read that setting,
  so changing it in the workspace build would also send Viva to the CV socket and would still leave the CV
  pages unrouted.

- **Compatibility decision and ownership.** Treat the enabled upload, history and CV socket as the retained
  server interface for a separately wired client. The workspace has no supported CV launch under either flag.
  The product owner decides whether to restore browser access or retire the retained interface. A follow-up
  for the client routing owner (spec 32) and the legacy CV owner would be needed to restore the pages and give
  CV its own endpoint configuration. Backend HTTP wiring (spec 23) owns any decision to expose the unmounted
  controller routes, and socket wiring (spec 22) owns any change to the upgrade paths. The historical
  `browser-audio-check.ts` starts a standalone CV socket at `/ws/interview` and expects a CV upload form
  at the workspace root. That script describes the former launch arrangement and cannot verify the current
  workspace. Its live provider calls were outside this offline audit.

- **Spec 34 baseline comparison.** Compared `git diff HEAD -- server/src/services/{resume,stt,tts}.service.ts`
  with the current call sites. `resume.service.ts` lost four lines containing an unused `lastError` declaration,
  its assignment and blank lines. The active upload extracts PDF text and the socket generates questions from
  the saved CV. The unmounted pre-interview controller is the sole caller of `analyzeResume`. Accepted the
  dead-code cleanup as an existing baseline difference without an effect on the exposed CV routes.
  Batch OpenAI STT removed the forced `language: "ur"`, replaced the prompt with mixed-language instructions,
  and added the optional Roman Urdu argument. The CV socket still calls batch STT with two arguments, so
  Urdu script remains the default while input language recognition and prompt wording can differ from HEAD.
  Buffered OpenAI TTS still uses `marin`, MP3 and the existing model override and forwards cancellation.
  Its prompt now asks for a calm Pakistani university oral examiner and preserves English technical words.
  The added `streamTextToSpeech` export has no caller and the CV socket still uses buffered TTS. The fake
  OpenAI boundary verified these STT and TTS request properties during the socket turn. These are existing,
  observable provider-request changes. The legacy CV owner owns any decision to restore the historical
  prompts or require live language and voice parity.

- **Offline reproduction and counts.** On Node 24.14.1, the loopback probe used the compiled `server/dist/index.js`
  and a real Express server and `ws` client. For each flag value, import the entry point in a fresh process
  with an ephemeral loopback listener, `CLIENT_ORIGINS=http://localhost:5173`, and module-boundary fakes
  for Supabase token lookup, Prisma, PDF extraction, OpenAI and Viva activation. POST a `resume` fixture with
  `%PDF-` magic bytes and bearer token `fake-token`, then GET history with and without that token. Use the
  allowed origin and send `{type:"interview.start", sampleRate:16000, interviewId:"cv-1", cvText:"ignored client text",
  accessToken:"fake-token"}` on both socket paths. On the enabled CV socket acknowledge the first audio with
  `assistant.audio.played`, then send `speech.start`, two PCM16 samples, `speech.end`, and `interview.end`.
  Confirm the transcript, second question, WAV input to fake STT and the terminal write. On Viva use a
  separate connection to send `{type:"hello", attemptId:"attempt-1", ticket:"fake-ticket", sampleRate:16000}`.
  For the client check, evaluate the route array and `legacyChildren` from `main.tsx` with stub page components
  and call `matchRoutes` with `/`, `/interview/cv-1`, `/profile`, `/result`, and the Viva live path.
  Six focused loopback tests passed per flag (12 total), plus the client route-table check. The existing
  focused `vivaWiring` and `vivaRoutes` suites passed 4 and 7 tests respectively. Full `npm test` passed
  308 server and 99 client tests with zero failures or skips. Server `npm run typecheck`, client `npx tsc -b`,
  and both `npm run build` commands passed. Client `npm run lint` passed with 0 errors and the existing 17 warnings.

- **Scope and deferrals.** No application or test source edits. Spec 44 has one static acceptance item and
  names no permanent unit tests. The fake-service probes ran from temporary files. The guide's zero-warning
  lint target has the existing 17-warning baseline, whose fixes fall outside this spec. There are no
  requirements-tagged items in spec 44. Live PDF persistence and speech were outside the offline verification.
  GitHub issue and PR steps were skipped because the repository has no remote.
