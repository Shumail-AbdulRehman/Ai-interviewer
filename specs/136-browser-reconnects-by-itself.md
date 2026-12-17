# Spec 136 — The browser reconnects by itself

**Status:** Done
**Depends on:** 131
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/src/lib/connectionWatch.ts`, `client/tests/connectionWatch.test.ts`
**Reuses:** `client/src/hooks/useVivaVoice.ts`, `client/src/lib/vivaSessionReducer.ts`

## Goal

The student's page notices lost internet at once, keeps trying for as long as the rules allow, and goes on when the internet is back.

## Scope

- Put an `id` in every `ping` and expect the `pong`. After 15 seconds without any message from the server, treat the connection as lost. Start this check only after the first `pong`, so it also works with a server that does not answer.
- Use the browser's offline and online events: show the lost connection at once, and try again as soon as the internet returns.
- Read the offline seconds and returns left from `ready`, and keep in the state until when the student can return. This replaces the fixed 2 minutes in the hook. Use 2 minutes when the server does not send them.
- When the limit passes, or the server answers `RESUME_EXPIRED`, end with a reason of its own for a lost connection.
- Keep the microphone closed while offline.
- This spec may edit: `useVivaVoice.ts`, `vivaSessionReducer.ts` and their tests.

## Explicit non-scope

- What the student reads → spec 138.

## Reuse first

- The retry with growing waits and the ticket for each try in `useVivaVoice.ts`.

## Steps

1. Write the watch as a small module with an injected clock and events.
2. Use it in the hook.
3. Extend the messages and the state.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/connectionWatch.test.ts` passes: a silent connection, a server without `pong`, offline and online events, and the limit passing. [unit]
- [x] The reducer tests cover `ready` with and without the new fields, and the new ending. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude) — Built. The browser pings only a server that sent the limits, so the order of going live cannot break it. A rejoin request gives up after 10 seconds. Server suite 708 of 708, client suite 238 of 238.
