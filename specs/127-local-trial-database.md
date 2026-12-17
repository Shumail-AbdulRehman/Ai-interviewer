# Spec 127 — Local trial database

**Status:** Done
**Depends on:** 121
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/scripts/localDatabase.ts`, `server/scripts/localAddress.ts`, `server/scripts/withLocalDatabase.ts`, `server/tests/localDatabase.test.ts`
**Reuses:** `server/prisma.config.ts`

## Goal

The whole app can run on the laptop with its own database, so trying a feature cannot touch the live one.

## Scope

- One command starts PostgreSQL on 127.0.0.1 only, from a development package, with its data in an ignored folder, and applies the migrations to it.
- One command runs the API or the worker against it, with recording on and its own job queue. `.env` is not changed.
- The commands refuse any address that is not this computer.
- This spec may edit: `server/package.json`, `server/package-lock.json`, `.gitignore`, `README.md`.

## Explicit non-scope

- Copying live data to the laptop → spec 120 keeps the two apart.

## Reuse first

- The normal migrations. Do not write a second schema.

## Steps

1. Add the development package.
2. Write both scripts and the guard with its test.
3. Start it once and check the new table.

## Done when

- [x] `cd server && node --import tsx --test tests/localDatabase.test.ts` passes: only a local address is accepted. [unit]
- [x] The local database starts and all migrations apply to it. [runtime]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-17** — Built by Claude. Uses `embedded-postgres` 17.6, the version the live database has. All 21 migrations applied on 127.0.0.1:55439.
- The API and the worker started against it.
