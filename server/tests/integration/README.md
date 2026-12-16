# Database integration tests

These tests use a disposable PostgreSQL database and synthetic users. They never use the application's normal database URL. The runner skips with a visible reason when `TEST_DATABASE_URL` is unset. If it is set, its database name must contain a separate `test` marker and must differ from the database named by both `DATABASE_URL` and `DIRECT_URL`, including when those URLs use different pooler and direct hostnames.

From `server/`, set `TEST_DATABASE_URL` to a dedicated disposable database, then run:

```bash
npm run db:test:deploy
npm run test:integration
```

`db:test:deploy` applies repository migrations only to `TEST_DATABASE_URL`. The integration suite creates synthetic fixture rows, deletes those rows in a `finally` block, and leaves the database and migration history intact.

Current suite covers cross-account and removed-membership attempt reads; concurrent reservations and attempt numbering; slot consumption, submission locking, and reused ticket rejection; cross-teacher and out-of-snapshot download rejection; and duplicate completion producing one evaluation and one outbox event. A live test database is required to execute those assertions.

## Historical viva migration rehearsal

`MIGRATION_TEST_DATABASE_URL=postgresql://USER@127.0.0.1:PORT/viva_migration_test npx tsx scripts/rehearseVivaMigration.ts`

Run from `server`. The PostgreSQL role needs permission to create a database. This
script only accepts a loopback host and a new database named `viva_migration_test`
(or that name with an alphanumeric suffix). It refuses an existing database and
never drops one. It also rejects configured application/integration database names.

The rehearsal applies the first fourteen migration SQL files, seeds synthetic
historical assignment/submission/asset/attempt/transcript/evaluation records, proves
that reserved, active and closing attempts each prevent the migration, and then
applies both viva migrations. Assertions verify the six archive record types,
plan conversion, original transcript/evaluation preservation, obsolete schema
removal and removal of queued remote solution-file deletions. It makes no remote
storage calls. SQL is applied directly; this database is a disposable rehearsal,
not a Prisma deployment target with `_prisma_migrations` bookkeeping.
