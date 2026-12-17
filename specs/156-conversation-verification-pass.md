# Spec 156 — Verification pass for the new style

**Status:** Done
**Depends on:** 142-155
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `docs/research/conversation-style-acceptance.md`
**Reuses:** `specs/PROGRESS.md`, `server/scripts/withLocalDatabase.ts`, `docs/research/conversation-style-current-state.md`

## Goal

The finished change is checked as a whole on the laptop, without cost, and what waits for the user is written down.

## Scope

- All unit tests, the browser tests, both typechecks and both builds.
- One interview on the local database with stand-in speech and stand-in AI: not understanding three times, a reconnect in the middle, more time, the mark and the report.
- Run the new checks over the examiner's questions of past interviews, reading only. Compare with the numbers in the research note. Write down counts only: no student's or examiner's line goes into this public repository.
- Update `ARCHITECTURE.md`, `docs/CURRENT_PIPELINE.md`, `PRODUCT.md` and the notes of the session.
- Write down the order for going live: server and worker first, then the website, while nobody is in an interview. No migration is needed.
- Write down what is not proven: how well the small model rewords real questions, and how 0.9 sounds to students. Give the user a short list of things to say in a trial interview.

## Explicit non-scope

- Going live → spec 142: only when the user asks.
- Paid runs of the conversation test → spec 142 rules them out.

## Reuse first

- `npm run db:local` and the checks of specs 142–155.

## Steps

1. Run everything.
2. Write the acceptance note.

## Done when

- [x] Both unit suites and the browser suite pass, with their counts in the Log. [suite]
- [x] The run on the local database did each step above. [requires: local PostgreSQL]
- [x] `cd server && npm run build` and `cd client && npm run build` pass. [static]

## Log

- **2026-12-17** (Claude, at the user's request) — See `docs/research/conversation-style-acceptance.md`.
