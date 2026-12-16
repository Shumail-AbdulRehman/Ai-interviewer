# Spec 95 — Hands-free listening in the live session

**Status:** Done
**Depends on:** 88, 89
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/tests/vivaHandsFree.test.ts`, `specs/inventory/95-hands-free-listening.md`
**Reuses:** `server/src/viva/live/session.ts`, `server/src/viva/live/session.default.ts`, `server/src/websocket/viva.socket.ts`, `server/src/viva/live/endpoint.ts`, `server/src/viva/live/transcriptSession.ts`, `server/src/viva/live/hindiScript.ts`, `server/tests/vivaSession.test.ts`

## Goal

The student just talks. The interview notices when they have finished, in a quiet or a noisy room.

## Scope

- The session uses one transcript session for the whole interview and the end-of-answer controller for every answer. The
  fixed loudness rule, the 700 ms grace timer, the 20 s silence timer and the per-answer connection are removed.
- Between "answer ended" and the examiner's first sound, new words cancel the pending reply and join the same answer.
  Nothing is stored twice.
- Long silence plays the gentle prompt once. A second silence is handled as no answer, like "I don't know".
- If transcription is stuck or degraded, finish the current answer with batch transcription and carry on.
- Captions show readable text (spec 87). The stored answer keeps the original.
- Store how each answer ended and the wait used (spec 85), and include both in the `viva_turn` log line.
- The old `answer.done` message is still accepted from browser tabs opened before the update, and is recorded as `manual`.
- "Repeat question" and "I need a moment" work as before.
- This spec may edit the session, its defaults, the socket handler and `server/tests/vivaSession.test.ts`.

## Explicit non-scope

- Better questions, holding lines and prepared follow-ups → spec 96.
- Removing the button from the screen → spec 97.

## Reuse first

- The controller decides and the session acts. No second silence rule may remain in `session.ts`.

## Steps

1. Turn the noise reproduction in the diagnosis into a failing test.
2. Replace per-answer connections and timers.
3. Re-check resume, leave, time limits and both controls.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaHandsFree.test.ts` passes: with noise at RMS 0.012 after speech, the answer ends without any button within 4 s. [unit]
- [x] Tests show a 2 s mid-answer pause stays one answer, late words cancel the pending reply, and a whole interview opens one connection. [unit]
- [x] `cd server && node --import tsx --test tests/vivaSession.test.ts` passes, with every changed expectation listed in the Log. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-14** — Rewrote `live/session.ts`. `vivaSession.test.ts` was rewritten with it. Changed expectations: no `answer.done` or `speech.start`; one transcription connection instead of one per answer; a half answer is dropped when the connection is lost but saved when the student leaves; the first failed batch transcription asks again and the second ends the interview as a technical failure.
- Checked on the finished code: all 624 server unit tests, server typecheck and build, all 183 client unit tests, client typecheck, lint (0 errors, 15 existing warnings) and build, and 64 mocked browser checks passed.
- Implemented by Claude instead of Codex, at the user's request (2026-12-14), while Codex was out of usage. No issue or PR: the repository has no remote.
