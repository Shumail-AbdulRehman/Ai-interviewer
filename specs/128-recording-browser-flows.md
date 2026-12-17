# Spec 128 — Recording browser flows

**Status:** Done
**Depends on:** 120-127
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/e2e/recording.spec.ts`
**Reuses:** `client/e2e/fixtures/workspace.ts`

## Goal

The listening and notice flows are proven in a real browser.

## Scope

- Play the whole interview, pause, move on the slider, change the speed.
- Play one transcript line.
- A piece that fails can be tried again.
- A report without audio has no player.
- The student sees the notice only when recording is on.
- No serious accessibility problem and no sideways scrolling at 320 px.
- This spec may edit: the fixtures in `client/e2e/fixtures/`.

## Explicit non-scope

- Fixing the app → spec 129 lists anything found.

## Reuse first

- The mocked workspace and the silent MP3 fixture.

## Steps

1. Add the mocked endpoints.
2. Write the flows and run the whole browser suite.

## Done when

- [x] `cd client && npx playwright test` passes with 0 failures; the real count is in the Log. [e2e]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-17** — Built by Claude. 13 recording flows; the whole browser suite has 166 tests, 0 failures. The old screenshots did not change.
- The recording flows passed five times in a row.
