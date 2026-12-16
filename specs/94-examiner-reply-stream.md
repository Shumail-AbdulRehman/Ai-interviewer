# Spec 94 — Examiner reply stream

**Status:** Done
**Depends on:** 91
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/viva/live/examinerTurn.ts`, `server/src/viva/live/examinerTurn.default.ts`, `server/tests/vivaExaminerTurn.test.ts`, `specs/inventory/94-examiner-reply-stream.md`
**Reuses:** `server/src/viva/live/judgeStream.ts`, `server/src/viva/live/judge.default.ts`, `server/src/viva/live/examinerPrompt.ts`, `server/src/viva/live/speculativeJudge.ts`

## Goal

Stream one reply from the model so the examiner starts speaking quickly, waits patiently when the model is slow, and
always says why a reply failed.

## Scope

- One streamed, cancellable call per answer, reading the three parts in order. Speech text is released as soon as a safe
  piece passes the wording checks. Point updates arrive last, while the examiner is already speaking.
- Two time limits from settings: at 1.5 s without a decision, report **slow** once and keep waiting; at 4 s in total,
  report **failed**. The old single 1.5 s cut-off is not carried over.
- Each part fails alone. A bad mirror clause is dropped and the question kept. A bad question reports "needs prepared
  follow-up" and keeps the decision and updates. Bad updates leave coverage unchanged.
- Every failure or dropped part has a code: timeout, provider, decision, question, hint or updates.
- It can start before the answer is final and be confirmed or cancelled. Keep the reuse rule in `speculativeJudge.ts`, and
  make that helper work with this stream as well as the old one.
- Allow enough output for all three parts, with a fixed cap.
- This spec may edit `server/src/viva/live/speculativeJudge.ts` and its test.

## Explicit non-scope

- Playing audio, holding lines and prepared follow-ups → spec 96.
- Removing `judgeStream.ts` → spec 98.

## Reuse first

- Follow the event replay, cancellation and speech-break approach in `judgeStream.ts`; move shared pieces rather than copying
  them.

## Steps

1. Write stream tests with slow, broken and partly valid output.
2. Implement the reader and the two time limits.
3. Adapt the early-start helper.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaExaminerTurn.test.ts` passes: speech text is released before the updates arrive, slow is reported once at 1.5 s, failure at 4 s, and each part fails alone with its own code. [unit]
- [x] `cd server && node --import tsx --test tests/vivaSpeculativeJudge.test.ts` passes for both streams. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-14** — One streamed call per answer: decision, spoken line, point updates. `createSpeculativeJudge` was replaced by the early start in the session, so its file keeps only `canReuse`, with its own tests.
- Checked on the finished code: all 624 server unit tests, server typecheck and build, all 183 client unit tests, client typecheck, lint (0 errors, 15 existing warnings) and build, and 64 mocked browser checks passed.
- Implemented by Claude instead of Codex, at the user's request (2026-12-14), while Codex was out of usage. No issue or PR: the repository has no remote.
