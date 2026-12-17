# Spec 141 — Rejoin verification pass

**Status:** Done
**Depends on:** 130-140
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `docs/research/rejoin-acceptance.md`
**Reuses:** `specs/PROGRESS.md`, `server/scripts/withLocalDatabase.ts`

## Goal

The finished feature is checked as a whole on the laptop, and what waits for the user is written down.

## Scope

- All unit tests, the browser tests, both typechecks and both builds.
- One run on the local database with stand-in speech, so it costs nothing: drop, return, a server stopped without warning, the limit, the cleanup, the mark's flag and the retake.
- An old website tab against the new server, and the new website against the old server.
- Update `ARCHITECTURE.md`, `README.md` and `PRODUCT.md` to what is true.
- Write down the order for going live: migration, server, website, while nobody is in an interview. And what is not proven: a real phone on weak internet, and how many interviews the small server can carry at once.

## Explicit non-scope

- Going live → spec 130: only when the user asks.

## Reuse first

- `npm run db:local` and the checks of specs 131–140.

## Steps

1. Run everything.
2. Write the acceptance note.

## Done when

- [x] Both unit suites and the browser suite pass, with their counts in the Log. [suite]
- [x] The run on the local database did each step above. [requires: local PostgreSQL]
- [x] `cd server && npm run build` and `cd client && npm run build` pass. [static]

## Log

- **2026-12-17** (Claude) — Local trial passed. See `docs/research/rejoin-acceptance.md`. Not live. Server suite 708 of 708, client suite 238 of 238.
