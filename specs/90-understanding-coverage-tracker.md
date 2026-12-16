# Spec 90 — Understanding coverage tracker

**Status:** Done
**Depends on:** 85
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/viva/live/coverage.ts`, `server/tests/vivaCoverage.test.ts`, `specs/inventory/90-understanding-coverage-tracker.md`
**Reuses:** `server/src/viva/contracts/coverage.ts`, `server/src/viva/contracts/topicGuide.ts`, `server/tests/vivaFixtures.ts`

## Goal

Know, after every answer, exactly which parts of a topic the student has shown, half shown, got wrong or not reached.

## Scope

Pure functions over the spec 85 contracts:

- Start a record from a guide: every understanding point is `none`.
- Apply one answer's updates. A later correct explanation can lift `contradicted` to `partly` or `met`. `met` never drops
  unless the student contradicts it.
- Pick the next target in a topic: contradicted, then partly, then none, in guide order. Skip a point already asked about
  twice, so the examiner never loops on one question.
- Say why a topic is finished: `covered` (all met), `plateau` (two follow-ups in a row changed nothing), or `stuck` (two
  "I don't know" answers in the topic). Otherwise it continues.
- List weak topics for a return visit: any `partly` or `contradicted` point, weakest first. Never a `stuck` topic.
- Produce a one-line summary of an earlier topic, with the student's own words, for later questions to refer to.
- Rebuild the same record from stored messages after a reconnect. Interviews stored before this change rebuild as
  `none` with their question counts.

## Explicit non-scope

- Question limits, time limits and topic order → spec 93.
- Asking the model for the updates → spec 91.
- The final mark → spec 92.

## Steps

1. Write tests for a strong, a half-right, a wrong-then-corrected, a stuck and a rambling student.
2. Implement the functions with no I/O and no clock.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaCoverage.test.ts` passes for all five students, target order and the two-questions-per-point limit. [unit]
- [x] A test rebuilds the record from stored messages and gets the same result as the live one. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-14** — Coverage is rebuilt after a reconnect by replaying the stored answers through the policy. A plateau needs every open point to have been asked once. Found in spec 98 and fixed: a half-understood point that had used its two questions was not offered for a return visit. It now gets one more question then.
- Checked on the finished code: all 624 server unit tests, server typecheck and build, all 183 client unit tests, client typecheck, lint (0 errors, 15 existing warnings) and build, and 64 mocked browser checks passed.
- Implemented by Claude instead of Codex, at the user's request (2026-12-14), while Codex was out of usage. No issue or PR: the repository has no remote.
