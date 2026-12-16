# Spec 96 — Conversational replies in the live session

**Status:** Done
**Depends on:** 86, 93, 94, 95
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/tests/vivaConversation.test.ts`, `specs/inventory/96-conversational-replies.md`
**Reuses:** `server/src/viva/live/session.ts`, `server/src/viva/live/session.default.ts`, `server/src/viva/live/examinerTurn.ts`, `server/src/viva/live/examinerTurn.default.ts`, `server/src/viva/live/speculativeJudge.ts`, `server/src/viva/live/policy.ts`, `server/src/viva/audio/voiceOutput.ts`, `server/tests/vivaSession.test.ts`

## Goal

The examiner replies quickly in one natural voice line, digs into the weak point, and never skips a topic because of a
technical problem.

## Scope

- Start the reply early, as soon as the answer looks finished, and confirm or cancel it when the answer ends.
- Speak the reply as one continuous line. The separate "Okay." clip is no longer played before a live reply.
- When the reply is slow, play one holding line, then the reply.
- When a reply fails, follow the order in spec 83 §8: prepared follow-up for the target point, easier question, repeat the
  question. Skip any step whose clip is missing. Only the policy may end a topic.
- Apply point updates when they arrive, before the next answer is judged. If the student answers first, wait for them up
  to the total reply limit.
- Store the target point, question source, point updates, gap, failure code and topic-end reason (spec 85), and log the
  failure code in `viva_turn`.
- After a reconnect, rebuild coverage from stored messages and continue on the same point.
- Remove the session's use of the old judge and of the one-answer transcription function.
- This spec may edit the session, its defaults, `voiceOutput.ts` and the two matching test files.

## Explicit non-scope

- Measuring quality with real models → spec 98.
- Marking changes → spec 92.

## Reuse first

- Use the policy's decision as it is. The session must not choose a topic or a point itself.

## Steps

1. Write one full scripted interview as a test: half answer, follow-up, wrong claim, return visit, closing.
2. Switch the session to the examiner reply stream.
3. Add the holding line and the failure order.
4. Re-run the resume, control and time-limit tests.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaConversation.test.ts` passes: a half answer gets a follow-up on the missing point, and the weak topic is revisited before closing. [unit]
- [x] Tests show each failure code leads to the prepared follow-up, is stored, and never changes topic by itself. [unit]
- [x] A timing test with fakes shows the reply's first audio is sent within 300 ms of the answer ending when the early start is confirmed. [unit]
- [x] `cd server && node --import tsx --test tests/vivaSession.test.ts` passes, with every changed expectation listed in the Log. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-14** — Failure order: the point's recorded follow-up, the easier question, then the same question. Clarifications go through the model. Topic progress on the screen never goes back. Added in spec 98: the voice is prepared in the student's pause and held back until the answer is over, so nothing is heard early.
- Checked on the finished code: all 624 server unit tests, server typecheck and build, all 183 client unit tests, client typecheck, lint (0 errors, 15 existing warnings) and build, and 64 mocked browser checks passed.
- Implemented by Claude instead of Codex, at the user's request (2026-12-14), while Codex was out of usage. No issue or PR: the repository has no remote.
