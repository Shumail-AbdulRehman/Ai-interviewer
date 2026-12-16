# Spec 88 — Automatic end-of-answer decision

**Status:** Done
**Depends on:** 84, 85, 87
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/viva/live/endpoint.ts`, `server/tests/vivaEndpoint.test.ts`, `specs/inventory/88-automatic-end-of-answer.md`
**Reuses:** `server/src/viva/live/hindiScript.ts`, `docs/research/live-probe-results.md`, `ARCHITECTURE.md#conversational-live-engine`

## Goal

Decide, with no button and in a noisy room, when the student has finished an answer.

## Scope

A pure controller with an injected clock and scheduler. It receives transcript partials with turn probability, a
"sound detected" signal, and control events. It reports: answer ended (with reason and wait), gentle prompt due,
no-answer due, and speech resumed.

- The waiting clock restarts only when **new words** appear, never because of loudness.
- The wait comes from spec 83 §1, taken from settings. An ending filler or joining word always counts as unfinished,
  whatever the probability.
- Continuing sound with no new words may extend the wait, but never past the 4 s maximum.
- With no words at all: gentle prompt after 10 s, no-answer after 25 s. "I need a moment" raises both by 30 s, once per
  question.
- After "answer ended", new words report "speech resumed" until the owner closes the turn. Sound alone does not.
- A revised partial with the same words (spelling or punctuation changes) is not new words.
- If no partials arrive although sound continues for 6 s, report "transcription stuck" so the owner can use the backup.

## Explicit non-scope

- Opening and reading the transcription connection → spec 89.
- Acting on these reports in the interview → spec 95.
- Final tuning of the waits → spec 98.

## Steps

1. Read the probe results. If they are missing, use the spec 83 defaults and say so in the Log.
2. Write the decision table as tests before the code.
3. Implement the controller with no I/O.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaEndpoint.test.ts` passes every row of the wait table, including the 4 s maximum. [unit]
- [x] A test with 30 s of constant room noise above the old 0.008 level after the last word ends the answer within 4 s. [unit]
- [x] Tests show that "because…" waits for the unfinished time, a 2 s thinking pause mid-answer does not end it, and late words report "speech resumed". [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-14** — The answer ends 600 ms after the last new word when it sounds finished, 1,200 ms when unsure, 2,500 ms when unfinished, at most 4,000 ms. Text that arrives up to 700 ms after the last sound does not reopen an answer. Tests also replay provider events recorded from computer-generated voices.
- Checked on the finished code: all 624 server unit tests, server typecheck and build, all 183 client unit tests, client typecheck, lint (0 errors, 15 existing warnings) and build, and 64 mocked browser checks passed.
- Implemented by Claude instead of Codex, at the user's request (2026-12-14), while Codex was out of usage. No issue or PR: the repository has no remote.
