# Spec 138 — What the student sees

**Status:** Done
**Depends on:** 135, 136
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/tests/lostConnection.test.ts`, `client/tests/lostConnection.test.tsx`
**Reuses:** `client/src/pages/student/LiveInterview.tsx`, `client/src/lib/liveViewModel.ts`, `DESIGN-SYSTEM.md#component-conventions`

## Goal

A student always knows that nothing is lost, how long they have to return, and what happens if they do not.

## Scope

- **Before starting** (get ready page, "How it goes"): if the internet drops, the interview waits. They have 5 minutes in total and can return 3 times.
- **While offline** (live page): the question stays on the screen, with the time left to return counting down, the returns left, and a hint to check the Wi-Fi or use mobile data. On the last return it says so.
- **Back again:** a short line that the interview goes on with the same question.
- **At the limit:** the interview has ended, what they said was sent to the teacher, and the teacher can give a retake. Not "see if you can rejoin".
- **My interviews:** the existing Rejoin button and time. An interview that ended this way does not say "Missed".
- A screen reader hears the change, but not every second. No colour alone. Works at 320 px.
- Simple English. The numbers come from the server.
- This spec may edit: `LiveInterview.tsx`, `liveViewModel.ts`, `GetReady.tsx`, `studentHomeModel.ts`, `account.ts` and their tests.

## Explicit non-scope

- Browser tests → spec 140.

## Reuse first

- The live screen's "reconnecting" state and the ending page. The design is in `design/v3/`.

## Steps

1. Write the words and the countdown as pure functions.
2. Show them on the pages.

## Done when

- [x] `cd client && npm test` covers the rules before starting, the countdown, the last return, the ending, and a server that sends no limits. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude) — Built. Server suite 708 of 708, client suite 238 of 238.
