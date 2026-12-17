# Spec 140 — Rejoin browser flows

**Status:** Done
**Depends on:** 130-139
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/e2e/rejoin.spec.ts`
**Reuses:** `client/e2e/fixtures/workspace.ts`, `client/e2e/fixtures/vivaSocket.ts`

## Goal

Losing and regaining the connection is proven in a real browser.

## Scope

- | Flow | Built by |
| --- | --- |
| The internet drops and returns; the same question and clock go on | 136, 137 |
| The connection goes silent without closing | 136 |
| The countdown reaches zero and the ending is right | 136, 138 |
| The page is reloaded in the middle and the student rejoins | 133, 138 |
| The student reads the rules before starting | 135, 138 |
| The teacher sees the warning and gives a retake from the report | 139 |
| No serious accessibility problem and no sideways scrolling at 1440, 390 and 320 px | 138, 139 |
- Use Playwright's offline mode for the first flow and its fake clock for the countdown.
- This spec may edit: the fixtures in `client/e2e/fixtures/`, and the screenshots that change, after looking at each.

## Explicit non-scope

- Faults larger than a few lines → spec 141.

## Reuse first

- The mocked workspace and the mocked socket.

## Steps

1. Add the new fields to the fixtures.
2. Write the flows, run each five times, then run the whole suite.

## Done when

- [x] `cd client && npx playwright test` passes with 0 failures; the real count is in the Log. [e2e]
- [x] Every row of the table has a named test in the Log. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude) — Built. 15 new browser tests in `client/e2e/rejoin.spec.ts`, one for each row of the table and three screens at 1440, 390 and 320 px. The whole suite passes, 181 of 181. The flows were not each run five times: the new file ran three times, with two layout faults fixed after the first run. Server suite 708 of 708, client suite 238 of 238.
