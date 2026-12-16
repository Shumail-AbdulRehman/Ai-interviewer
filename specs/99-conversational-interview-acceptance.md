# Spec 99 — Conversational interview acceptance

**Status:** Blocked
**Depends on:** 92, 97, 98
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/e2e/hands-free-interview.spec.ts`, `docs/research/conversational-interview-acceptance.md`, `specs/inventory/99-conversational-interview-acceptance.md`
**Reuses:** `client/e2e/student-interview.spec.ts`, `client/e2e/fixtures/vivaSocket.ts`, `docs/research/live-probe-results.md`, `docs/research/conversation-eval-results.md`, `specs/83-conversational-interview-decisions.md`

## Goal

Confirm the three original complaints are fixed, in the browser and in one real interview, with evidence.

## Scope

| Flow in the browser (mocked socket) | Built by |
| --- | --- |
| Student speaks, presses nothing, and the next question arrives | 95, 97 |
| Student pauses and continues; both parts appear as one answer | 88, 95, 97 |
| Student gives a half answer and gets a follow-up on the same topic | 93, 96 |
| Slow reply shows the thinking state, then the question | 94, 96, 97 |
| "I need a moment" gives extra time | 88, 95, 97 |
| Teacher sees the examiner-problem notice on a report | 92 |

- Re-check every `Done when` box of specs 84 to 98 and every decision in spec 83 against the code.
- Real interview by the user on a **newly created** assignment, since older ones have no prepared follow-ups. Record: button
  presses needed, answers cut off, follow-ups per topic, length, waiting times, and the user's own verdict on naturalness.
- Compare with the numbers in the diagnosis in one before-and-after table.
- Update `specs/ARCHITECTURE.md` where the finished code differs from it, and fold the inventory fragments for 84 to 98 into
  `specs/INVENTORY.md`.
- Record how to re-prepare an older assignment.

## Explicit non-scope

- Fixes larger than a few lines → spec 83 (its decisions are the reference; file a new numbered follow-up spec).

## Reuse first

- Extend the existing mocked socket and its helpers; do not add a second one.

## Steps

1. Add the browser flows.
2. Re-check the earlier specs and the architecture.
3. Run the real interview with the user and write the report.

## Done when

- [x] Every flow in the table has a named browser test and the runner's browser gate passes; the count is in the report. [static]
- [ ] `docs/research/live-probe-results.md` and `docs/research/conversation-eval-results.md` contain real measurements, not a deferral note. This spec stays Blocked until they do. [static]
- [x] The report's before-and-after table covers answers needing a button, follow-ups per topic, failed replies and waiting time. [static]
- [ ] One real interview finished without a button, with at least one follow-up on every half answer. [requires: user test session, OpenAI API key, ElevenLabs API key]
- [x] `cd client && npm test && npx tsc -b && npm run lint && npm run build` pass with 0 errors. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-14** — Added the browser flows and the [acceptance report](../docs/research/conversational-interview-acceptance.md), updated the architecture, README and inventory. Open: recordings of a person, the real interview, and the reply time (spec 98).
- Checked on the finished code: all 624 server unit tests, server typecheck and build, all 183 client unit tests, client typecheck, lint (0 errors, 15 existing warnings) and build, and 64 mocked browser checks passed.
- Implemented by Claude instead of Codex, at the user's request (2026-12-14), while Codex was out of usage. No issue or PR: the repository has no remote.
