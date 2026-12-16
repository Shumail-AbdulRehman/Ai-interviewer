# Spec 89 — One transcription connection per interview

**Status:** Done
**Depends on:** 84, 85
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/viva/live/transcriptSession.ts`, `server/tests/vivaTranscriptSession.test.ts`, `specs/inventory/89-interview-long-transcription.md`
**Reuses:** `server/src/services/elevenLabsRealtimeStt.service.ts`, `server/tests/elevenLabsRealtimeStt.test.ts`, `docs/research/live-probe-results.md`

## Goal

Keep one transcription connection open for the whole interview, so the first words of every answer are heard and no
answer waits for a new connection.

## Scope

- A transcript session that opens once, accepts audio continuously, and is told when each answer starts and ends. It
  reports partials with turn probability and the final text of each answer.
- It uses `manual` commit mode, so only our server ends an answer. Text the provider commits by itself on a long answer
  is joined to the same answer.
- Commits are spaced out; the provider warns about several in quick succession.
- While the examiner speaks, it sends the smallest keep-alive the probe showed to work, so the 15 s idle close never
  happens.
- If the connection drops, it reconnects without ending the interview, resends the current answer's audio held in
  memory, and reports "degraded" so the owner can use batch transcription. Raw audio is never stored.
- When the provider's session limit is reached, it opens the replacement between answers.
- Words from a finished answer can never appear in the next one.
- This spec may edit the existing service and its test. Its current one-answer function keeps working until spec 96
  stops using it.

## Explicit non-scope

- Deciding when an answer ends → spec 88.
- Connecting this to the live interview → spec 95.

## Reuse first

- Reuse the service's connection, authentication, buffering and error mapping. Do not add a provider SDK.

## Steps

1. Read the probe results and the current provider documentation; note the URL and date in the Log.
2. Extend the service for many answers on one connection.
3. Build the transcript session on top, with fakes for the socket and clock.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaTranscriptSession.test.ts` passes: three answers use one connection, idle time sends keep-alives, and late text never crosses into the next answer. [unit]
- [x] Tests show a dropped connection reconnects with the current answer's audio, and a second drop reports "degraded". [unit]
- [x] `cd server && node --import tsx --test tests/elevenLabsRealtimeStt.test.ts` passes unchanged for the existing function. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-14** — One connection per interview with keep-alive and one reconnect. The third box was true when this spec was finished; spec 98 then removed the old one-answer function, and `elevenLabsRealtimeStt.test.ts` now covers the new one.
- Checked on the finished code: all 624 server unit tests, server typecheck and build, all 183 client unit tests, client typecheck, lint (0 errors, 15 existing warnings) and build, and 64 mocked browser checks passed.
- Implemented by Claude instead of Codex, at the user's request (2026-12-14), while Codex was out of usage. No issue or PR: the repository has no remote.
