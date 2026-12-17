# Spec 133 — Save each disconnection

**Status:** Done
**Depends on:** 131
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/tests/vivaDisconnections.test.ts`
**Reuses:** `server/src/viva/live/offlineTime.ts` (spec 131), `server/src/websocket/viva.socket.ts`, `server/src/viva/live/session.default.ts`

## Goal

The server notices a lost connection within 20 seconds, writes it down, and lets the student back in only inside the limits.

## Scope

- Check the connection every 5 seconds and close it after 15 seconds without any sign of the student. Any message or reply is a sign. Remember when the last one came.
- Answer a `ping` that carries an `id` with a `pong` that repeats it. Never answer a `ping` without one: tabs with the old website treat an unknown message as a fault.
- On a lost connection, store when the student was last heard and until when they may return. While connected, keep that last moment up to date, so a server crash leaves the right limit behind.
- On return, close the open disconnection and add it to the list, in the same transaction that claims the interview. If the server crashed and stored no start, use the attempt's last activity.
- Refuse a return after the limit with the existing `RESUME_EXPIRED`.
- Set the latest possible end at the start: 12 minutes plus the 5 minutes offline. It then never changes, and the existing checks on it stay right.
- Tell the browser in `ready` how many offline seconds and returns are left.
- A failed save at the end of an interview keeps today's 2 minutes and is not a disconnection.
- This spec may edit: `viva.socket.ts`, `session.ts` (only `disconnect`, `release` and `ready`), `session.default.ts`, `interviewPolicy.service.ts`, and the tests that use them.

## Explicit non-scope

- Stopping the clock → spec 137.
- What happens to an interview that nobody returned to → spec 134.
- The browser's part → spec 136.

## Reuse first

- The socket claim (`activate`, `renew`, `release`), the one-use ticket and `jobs/completeAttempt.ts`, which already ends attempts after `resumeUntil`.

## Steps

1. Pass the moment the student was last heard from the socket to the release.
2. Let the claim work out the limit from the stored disconnections.
3. Test with the existing fake database, clock and sockets.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaDisconnections.test.ts` passes: a clean drop, a silent drop, three returns and a fourth drop, a short drop after the third return, 5 minutes used up, a server crash, and an old tab that gets no `pong`. [unit]
- [x] A student with a valid return is never refused because of the 12 minutes. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude) — Built. After a server crash the student gets at least a minute to return. Server suite 708 of 708, client suite 238 of 238.
