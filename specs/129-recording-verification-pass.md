# Spec 129 — Recording verification pass

**Status:** Done
**Depends on:** 120-128
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `docs/research/interview-recording-acceptance.md`
**Reuses:** `specs/PROGRESS.md`

## Goal

The finished feature is checked as a whole on the laptop, and what still waits on the user is written down.

## Scope

- Both unit suites, the browser suite, both typechecks and both builds.
- One run with real parts on the local database: session, private storage, the API and the deletion. Made-up sound, no paid service.
- The shared database and the live server are unchanged.
- Steering docs, README and PRODUCT say what is true now.

## Explicit non-scope

- Deploying → the user decides after trying it; recorded for spec 120.

## Reuse first

- The checks of specs 121–128.

## Steps

1. Run everything.
2. Write the acceptance note and what is left.

## Done when

- [x] Both unit suites and the browser suite pass, with their counts in the Log. [suite]
- [x] A piece goes to private storage, comes back the same through the API, and is gone after the deletion. [requires: Cloudinary, local PostgreSQL]
- [x] `cd server && npm run build` and `cd client && npm run build` pass. [static]

## Log

- **2026-12-17** — Built by Claude. Results and what waits for the user: [acceptance note](../docs/research/interview-recording-acceptance.md).
