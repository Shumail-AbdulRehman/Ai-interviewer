# Spec 155 — Browser flows for the new style

**Status:** Done
**Depends on:** 142-154
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/e2e/conversation-style.spec.ts`
**Reuses:** `client/e2e/fixtures/vivaSocket.ts`, `client/e2e/fixtures/workspace.ts`, `client/src/pages/student/GetReady.tsx`

## Goal

What a student sees of the new style works in a real browser.

## Scope

- | Flow | Built by |
| --- | --- |
| The student does not understand; the page shows that the question is being reworded, then the new wording | 152, 154 |
| Three rewordings, then the next topic | 150, 154 |
| The interview gets more time; the last-minute cue appears at 14 minutes and not before | 151, 152 |
| The voice plays at 0.9 with the same pitch | 152, 154 |
| An interview with an old server, without the new fields, works as before | 143, 152 |
| The student reads before starting: up to 15 minutes, and what to say when a question is not clear | 155 |
| No serious accessibility problem and no sideways scrolling on Get ready at 1440, 390 and 320 px | 155 |
- Add the two short facts to the Get ready page, in its existing list and style.
- Confirm that new courses use open times, so a 15-minute interview does not run into another student's time.
- This spec may edit: `GetReady.tsx` and its unit test, the fixtures, and the Get ready pictures after looking at each.

## Explicit non-scope

- Faults larger than a few lines → spec 156.

## Reuse first

- The mocked workspace and the mocked socket.

## Steps

1. Add the fields to the fixtures.
2. Write the page text and the flows.
3. Run the whole suite.

## Done when

- [x] `cd client && npx playwright test` passes with 0 failures; the real count is in the Log. [e2e]
- [x] `cd client && npm test` passes, with both new facts checked in the Get ready test. [unit]
- [x] Every row of the table has a named test in the Log. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude, at the user's request) — Five flows in `client/e2e/conversation-style.spec.ts`. Also added: the page says "is asking it in easier words", because the old note was only visible on the student's turn. Deviation: "5 to 12 min" on the student's list became "5 to 15 min".
