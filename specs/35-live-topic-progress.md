# Spec 35 — Live topic progress

**Status:** Done
**Depends on:** 22, 24, 31, 33
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `specs/ARCHITECTURE.md#live-socket-protocol`, `specs/inventory/35-live-topic-progress.md`
**Reuses:** `ARCHITECTURE.md#live-socket-protocol`, `server/src/viva/live/session.ts`, `server/tests/vivaSession.test.ts`, `client/src/lib/vivaSessionReducer.ts`, `client/tests/vivaSessionReducer.test.ts`, `client/src/pages/student/LiveInterview.tsx`, `client/e2e/student-interview.spec.ts`

## Goal

Refresh the student's topic counter when the examiner moves to the next topic on the same socket connection.

Spec 33 reproduced the defect in Chromium. The next topic's opening question appeared while the header still showed
“Topic 1 of 5.” The session sends topic position in the initial `ready` frame. The client uses that position until the
next connection, where a resumed `ready` already restores the correct counter.

## Scope

- Define a server frame for topic progress in the socket contract. Send it when advancing to a different topic on
  the active connection. Keep the one-based wire index and the existing `ready` handshake for joins and resumes.
- Validate and apply progress in the client reducer so the existing live page updates when the next topic begins.
  Keep the question, caption, audio and session phase on their existing paths.
- Edit the existing `server/src/viva/live/session.ts` and `server/tests/vivaSession.test.ts` from spec 22 and
  `client/src/lib/vivaSessionReducer.ts` and `client/tests/vivaSessionReducer.test.ts` from spec 24. This dependent
  spec may make the progress-specific changes in those files. Reuse the existing fake provider and socket setup.

## Explicit non-scope

- Interview policy and topic ordering stay with spec 10. Retry windows and provider behavior stay with spec 22.
- Visual changes to the live screen stay with spec 31. Browser regression updates and verification stay with spec 33.

## Steps

1. Document the progress frame in the socket contract, preserving `ready` for joins and resumes.
2. Send progress on a topic transition and extend the session unit tests.
3. Parse and apply the frame in the reducer and extend its unit tests.
4. Record the final wire frame and where it belongs in the mocked sequence for spec 33. Its browser regression
   will use that frame to assert “Topic 2 of 5” without reconnecting, then check that the reconnect test still passes.

## Done when

- [x] `server/tests/vivaSession.test.ts` sees a topic update on a next-topic transition and no update on a same-topic
      follow-up. The full server unit suite passes. [unit]
- [x] `client/tests/vivaSessionReducer.test.ts` covers valid progress and rejects malformed or out-of-bounds progress.
      The full client unit suite passes. [unit]
- [x] Server typecheck and build pass. Client typecheck, lint and build pass. [static]
- [x] The Log records the new frame and the exact socket test sequence for re-enabling the spec 33 regression. [static]

## Log

- **2026-12-11** — The live session now sends `{"type":"topic.progress","topicIndex":2}` when opening Topic 2 on
  the same connection. The frame carries only the one-based index because the frozen topic count comes from `ready`.
  The parser requires a positive safe integer, and the reducer ignores indices beyond the count from `ready`.
  Accepted progress updates the zero-based index already displayed by the live page.
- **Verification.** The focused server session file passed 15 tests and the focused client reducer file passed 14.
  The full unit suites passed 283 server tests and 92 client tests, with zero failures or skips. Server typecheck and
  build and client typecheck, lint and build passed. Client lint had zero errors and the same 17 pre-existing warnings.
- **Spec 33 handoff.** In `student advances to Topic 2 of 5 within the same connection (spec 35)`, let the mock
  respond to `hello` with `ready {resumed:false, elapsedSec:0, topicIndex:1, topicCount:5}`, `state: examiner`,
  the final `topic-1-opener` question and its prepared audio. On `audio.played` for the opener, send `state: listening`
  and the partial caption. On `answer.done`, send the final caption, `state: thinking`, `state: examiner`,
  `{"type":"topic.progress","topicIndex":2}`, the final `topic-2-opener` question and its prepared audio, in that order.
  Re-enable the test and assert that the second opener and “Topic 2 of 5” appear with one join and one `hello`.
  Rerun `student reconnects with a fresh join ticket, then confirms Leave` with its existing resumed `ready`
  at `topicIndex:2` and `topicCount:5`. Browser test updates and execution belong to spec 33.
- **Scope.** No deviations or requirements-tagged checks. GitHub issue and PR steps were skipped because the
  repository has no remote.
