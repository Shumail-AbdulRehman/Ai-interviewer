# Spec 132 — Room for students who return together

**Status:** Done
**Depends on:** 130
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** —
**Reuses:** `server/src/middlewares/operational.middleware.ts`

## Goal

A whole class behind one internet connection can come back at the same moment without being refused.

## Scope

- Remove the limits for one network address, 4 open connections and 12 new ones a minute (user, 2026-12-17). A class shares one address.
- Keep the total of 200 connections, the origin check and the one-use ticket. These are what keep strangers out.
- Keep the limiter for other requests as it is.
- This spec may edit: `operational.middleware.ts`, `server/tests/operational.test.ts`.

## Explicit non-scope

- How many interviews the small server and the speech service can carry at once → spec 141 lists it as not proven.

## Reuse first

- `createWebSocketAdmission`.

## Steps

1. Remove the count for each address and the helper that reads it.
2. Test a class that returns together.

## Done when

- [x] `cd server && node --import tsx --test tests/operational.test.ts` passes: 60 students on one network reconnect while their 60 old connections are still open, and the limit for the whole server holds. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude) — Built. The user wanted no limit for one network, so it was removed instead of raised. Server suite 708 of 708, client suite 238 of 238.
