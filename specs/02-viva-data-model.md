# Spec 02 — Viva data model and migration

**Status:** Done
**Depends on:** Spec 00
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/prisma/schema.prisma`, `server/prisma/migrations/20261210000000_viva_redesign/`, `server/tests/vivaSchema.test.ts`, `specs/inventory/02-viva-data-model.md`
**Reuses:** `ARCHITECTURE.md#data-model`

## Goal

Add every column, enum and table the redesign needs in **one** additive migration, so all later specs build on a fixed
schema. Nothing is dropped; legacy columns stay for old rows.

## Scope

Exactly the changes listed in `ARCHITECTURE.md#data-model`:

- `Assignment`: prepare status/step/attempts/error, interview date range, daily start/end minutes, timezone, topic guide
  JSON with version/model/prompt version.
- `InterviewAccessGrant`: `slotStartsAt` (nullable for legacy rows) + an index on (`slotStartsAt`).
- New `PreparedAudio` table with the unique key described there and a relation to `Assignment` (cascade delete).
- `AssignmentInterviewMessage`: `topicId`, `move`, `liveVerdict`, `timing` JSON; index on (`attemptId`, `topicId`).
- `InterviewEvaluation`: AI/teacher score fields, review flags, `scoreStatus` enum.
- Enums: `AssignmentPrepareStatus` (`PREPARING`, `READY`, `FAILED`), `AssignmentPrepareStep` (`READ_PDF`,
  `BUILD_GUIDE`, `MAKE_AUDIO`, `SCHEDULE`, `PUBLISH`, `DONE`), `EvaluationScoreStatus` (`SCORED`, `INCOMPLETE`).
  `move` and `liveVerdict` are plain strings validated by the contracts (spec 03), not DB enums, so prompt changes do
  not need migrations.

## Explicit non-scope

- Zod contracts for the JSON columns → spec 03.
- Any service or controller code using the new fields → specs 08 onward.
- Data backfill of old assignments → spec 00 (decided: legacy rows stay in the old shape).

## Reuse first

- Follow the existing migration folder naming (`YYYYMMDDHHMMSS_name`) and the existing schema style (cuid ids,
  `@db.VarChar` lengths, explicit indexes).
- Generated client lives in `server/src/generated/prisma/`; regenerate, never hand-edit.

## Steps

1. Edit `schema.prisma` with the additions; keep every existing field.
2. Create the migration with `npx prisma migrate dev --name viva_redesign --create-only` against a local database, then
   rename the folder to the owned name if the timestamp differs (record the real name in the Log and inventory).
   If no database is available, write the SQL by hand following the existing migrations and say so in the Log.
3. Run `npx prisma generate`.
4. Write `tests/vivaSchema.test.ts`: imports the generated enums and asserts the new enum members exist, and a
   type-level check (assignments to the generated input types) that compiles only if the new fields exist.

## Done when

- [x] `node --import tsx --test tests/vivaSchema.test.ts` passes: the three new enums have exactly the listed members. [unit]
- [x] `npm test` (server) passes with 0 failures; count in the Log. [unit]
- [ ] `npx prisma migrate deploy` applies cleanly to an empty test database and `npm run test:integration` still
      passes. [requires: PostgreSQL test database]
- [x] The migration contains no `DROP` statements. [static]
- [x] `specs/inventory/02-viva-data-model.md` lists the new models, enums and fields. [static]
- [x] `npm run typecheck` passes with 0 errors. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-10** — Added preparation and guide fields, indexed grant slots, prepared audio, message metadata,
  and evaluation scores and review fields in `server/prisma/schema.prisma` and the single owned migration
  `20261210000000_viva_redesign`. Wrote the SQL by hand with database verification deferred. The migration matches
  Prisma's offline schema diff from the pre-change schema, plus a partial unique index for global audio because
  PostgreSQL's ordinary compound unique index permits duplicate keys containing null. The SQL contains no `DROP`
  statements.
- The architecture describes preserving legacy blueprint columns. The earlier archive migration already removed
  those columns from the active schema. Spec 02 preserves every field present at the start, including the assessment
  plan and its review metadata. Spec 15 supplies the 5/10-minute bounds and configured timezone on Viva creation.
  Existing assignment writes retain their duration defaults, and legacy rows can omit the new duration and timezone.
- Prisma Client generation passed. The schema tests passed **3 of 3** and the full server unit suite passed **92 of 92**.
  The generated-input fixtures compiled separately with `tsc` because the server typecheck covers `src` and `tsx`
  transpiles tests. Server typecheck had zero errors and the build passed.
- Deferred: needs PostgreSQL test database. `npx prisma migrate deploy` and `npm run test:integration` are unchecked.
  GitHub issue and PR steps were skipped because the repository has no remote.
